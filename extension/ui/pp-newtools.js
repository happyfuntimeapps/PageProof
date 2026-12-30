// New tools and tabs (picks, 2026-11-24):
//  1. Copies found › Credit search   (#credit)   PP_WATCH credit line search
//  2. Copies found › Watching        (#watching) PP_WATCH watch list
//  3. Registrations (inside Clients and photos, ui/pp-clients.js): photos with copies but no VA number yet
//  5. Site panel and Who's behind this site: names it goes by, brand to company, is it active
//     (the chosen way of finding the company behind a site; only actively registered companies are pursued)
const NT = { regTab: 'none', regMore: 200, creditOpen: '' };
const ntDate = iso => { if (!iso) return ''; const d = new Date(typeof iso === 'number' ? iso : iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US'); };
async function ntCopy(text, what) {
  try { await navigator.clipboard.writeText(text); toast((what || 'Copied') + '.'); }
  catch (e) { toast('Copy did not work here. Select the text and press Ctrl+C.'); }
}
const ntCard = (title, body, right = '') => `<section class="card pad" style="display:flex;flex-direction:column;gap:12px"><div class="row" style="gap:10px;flex-wrap:wrap"><h2 style="margin:0">${title}</h2><span style="margin-left:auto" class="row">${right}</span></div>${body}</section>`;
async function ntKeepNote() {
  try { const q = await FC.quietOK(); if (q.ok) return ''; return `<div class="banner info" style="padding:10px 12px"><span>${q.why === 'paused' ? 'Keep searching is paused, so this waits until you press Resume.' : q.why === 'hours' ? 'Outside your hours: this carries on when your hours start.' : q.why === 'nonet' ? 'The internet is down: this carries on by itself when it is back.' : 'Keep searching is off. This runs alongside Keep searching, so turn it on to use it.'} <a href="#keep">Keep searching</a></span></div>`; } catch (e) { return ''; }
}

// ================================================================ 1. Credit search: ui/pp-credit.js (calm look)
const ntPer = per => { const p = Object.entries(per || {}); return p.length ? p.map(([e, n]) => (PP_WATCH.ENG_NAME[e] || e) + ' listed ' + n).join(', ') : 'Nothing listed'; };

// ================================================================ Extra searches: progress and "is it worth it?"
// (2026-11-25: "We need stats for almost everything".) Credit search and Watching each
// count what they did and how long it took, in PP_STATS (numbers only). The same numbers show on
// Keep searching (last 7 days) and on Settings › How PageProof is doing (Today / 7 / 30 days).
function ntExtraRows(D) {
  const c = k => (D && D.c && D.c[k]) || 0, mins = k => Math.round(((D && D.t && D.t[k] && D.t[k].s) || 0) / 60000);
  const per = (m, n) => n ? (m / n < 1 ? 'under 1 min' : '~' + Math.round(m / n).toLocaleString() + ' min') + ' a copy' : 'no copies yet';
  return [
    { k: 'credit', name: 'Credit search, photo clients', work: `${c('credit.search').toLocaleString()} searches (Google ${c('credit.search.google').toLocaleString()}, Bing ${c('credit.search.bing').toLocaleString()}) · links Google ${c('credit.links.google').toLocaleString()}, Bing ${c('credit.links.bing').toLocaleString()}, both ${c('credit.links.both').toLocaleString()} · ${c('credit.page').toLocaleString()} pages read · ${c('credit.none').toLocaleString()} credit but no photo${c('credit.known') ? ' · ' + c('credit.known').toLocaleString() + ' already known' : ''}${c('credit.full') ? ' · full photo checks ' + c('credit.full').toLocaleString() + ' (' + c('credit.full.found').toLocaleString() + ' found)' : ''}${c('credit.robot') ? ' · robot checks: Google ' + c('credit.robot.google') + ', Bing ' + c('credit.robot.bing') : ''}`, found: c('credit.found'), mins: mins('credit.step'), runs: c('credit.search') },
    { k: 'watch', name: 'Watching', work: `${c('watch.check').toLocaleString()} checks · ${c('watch.post').toLocaleString()} new posts · ${c('watch.pic').toLocaleString()} pictures${c('watch.wall') ? ' · ' + c('watch.wall') + ' asked to log in' : ''}`, found: c('watch.found'), mins: mins('watch.step'), runs: c('watch.check') },
    // Whole library check (big batch #5): fingerprints made, pictures that matched another photo.
    { k: 'library', name: 'Whole library check', work: `${c('lib.looks').toLocaleString()} fingerprints made · ${c('lib.noPreview').toLocaleString()} photos without a preview inside · ${c('lib.spotted').toLocaleString()} pictures matched another photo${c('lib.slowDrive') ? ' · Drive slow ' + c('lib.slowDrive') + ' times' : ''}`, found: c('lib.found'), mins: 0, runs: c('lib.looks') },
    // Video search (2026-12-30): only once it has been used.
    ...(c('video.run') ? [{ k: 'video', name: 'Credit search, video clients', work: `${plural(c('video.run'), 'search', 'searches')} (Google ${c('video.search.google').toLocaleString()}, Bing ${c('video.search.bing').toLocaleString()} pages of results) · ${c('video.page').toLocaleString()} pages read · ${c('video.pageFail').toLocaleString()} would not open · embedded ${c('video.embed')}, own copy ${c('video.own')}, credited ${c('video.credit')}, name only ${c('video.name')}`, found: c('video.ans.stolen'), mins: mins('video.step'), runs: c('video.run') }] : []),
  ].map(r => ({ ...r, worth: per(r.mins, r.found) }));
}
async function ntStatsDays(n) {
  try {
    const all = await PP_STATS.all(), out = [];
    for (let i = 0; i < n; i++) { const d = new Date(Date.now() - i * 864e5); out.push(all.days[PP_STATS.dayKey(d)]); }
    return PP_STATS.sum(out);
  } catch (e) { return { c: {}, t: {} }; }
}
// The rows of the Extra searches card on Keep searching (fc-keep.js): what each one is doing
// now, and its last 7 days.
async function ntKeepExtraRows() {
  let creditNow = '', watchNow = '';
  try {
    const cfg = await PP_WATCH.creditCfg(), st = await PP_WATCH.creditState(), live = PP_WATCH.live() || await PP_WATCH.runInfo();
    const last = st.log[st.log.length - 1];
    if (live && !live.end) creditNow = `<b>Searching ${esc(live.client)}'s credit lines</b> on the Credit search page: ${live.wDone} of ${live.words} wordings, ${live.read} of ${live.pages} pages read.`;
    else if (!cfg.on) creditNow = 'Off. Turn it on from the Credit search page.';
    else creditNow = (st.queue.length ? `<b>${plural(st.queue.length, 'credited page')} waiting to be read.</b> ` : '') + (last ? `Last search ${esc(shortDate(last.at))}: ${esc(last.client)}, <span class="mono">${esc(last.words)}</span> (${last.per ? esc(ntPer(last.per)) : plural(last.links, 'page') + ' listed'}).` : 'No searches yet.') + ` One wording on Google and Bing every ${cfg.every} minutes at most.`;
  } catch (e) { /* none */ }
  try {
    const items = (await PP_WATCH.watchList(await FC.allCopiesSoft())).filter(x => !x.off);   // 2026-11-30: the last copies at once, Keep searching opens faster
    const busy = items.find(x => x.pend && x.pend.length);
    const lastAt = Math.max(0, ...items.map(x => Date.parse(x.last || 0) || 0));
    watchNow = !items.length ? 'Nothing watched yet. Sites and accounts with 2 or more Stolen copies are added by themselves.'
      : busy ? `<b>Checking ${esc(busy.label)}</b>: ${plural(busy.pend.length, 'new post')} left to look at.`
      : `${plural(items.length, 'site or account', 'sites and accounts')} watched, each checked once a week.${lastAt ? ' Last check ' + esc(shortDate(new Date(lastAt).toISOString())) + '.' : ''}`;
  } catch (e) { /* none */ }
  let libNow = '';
  try {
    const k = await FC.keep(), m = (await FC.meta.get('libLooks')) || {};
    libNow = k.libCheck === false ? 'Off. Turn it on in Keep searching › Settings.' : m.total ? `<b>${(m.have || 0).toLocaleString()} of ${m.total.toLocaleString()} photos</b> have a fingerprint${m.left ? ', ' + m.left.toLocaleString() + ' to go' : ''}.` : 'Starts with the next Keep searching run.';
  } catch (e) { /* none */ }
  const now = { credit: creditNow, watch: watchNow, library: libNow, video: 'Searches video clients\' names and handles, and reads the pages it finds.' }, link = { video: '#video?tab=stats', credit: '#credit?tab=stats', watch: '#watching', library: '#keep?tab=settings' };
  return ntExtraRows(await ntStatsDays(7)).map(r => ({ ...r, now: now[r.k], href: link[r.k] }));
}

// ================================================================ 4. Legal portal card (2026-11-25)
// The firm's "Add Infringement" form, field for field and in its order, filled from the copy, so
// each value can be copied straight into the portal. Nothing is sent anywhere: it only copies.
const ntBare = u => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/[#?].*$/, '').replace(/\/+$/, '').toLowerCase();
function ntCaptureOf(c, log) {
  const urls = [c.url, ...(c.alts || []), c.rp && c.rp.post].filter(Boolean).map(ntBare);
  const caps = (log || []).filter(e => urls.includes(ntBare(e.url)));
  const lastSave = e => (e.saves && e.saves.length ? e.saves[e.saves.length - 1] : null);
  const saved = caps.filter(lastSave).sort((a, b) => String(lastSave(b).at).localeCompare(String(lastSave(a).at)))[0];
  const cap = saved || caps.sort((a, b) => String(b.time).localeCompare(String(a.time)))[0] || null;
  return { cap, save: saved ? lastSave(saved) : null };
}
const NT_METHOD = c => c.via === 'credit' ? 'Credit search (Google and Bing text search)' : c.via === 'watch' ? 'Watch list (new posts on a repeat site)' : c.via === 'library' ? 'Whole library check (spotted while searching another photo)'
  : 'Reverse image search' + (c.engines && c.engines.length ? ' (' + c.engines.map(e => ({ google: 'Google Lens', yandex: 'Yandex', bing: 'Bing' }[e] || e)).join(', ') + ')' : '');
async function ntPortalValues(c, p, reg) {
  const log = (await api.storage.local.get('log').catch(() => ({}))).log || [];
  const { cap, save } = ntCaptureOf(c, log);
  const pf = c.pf && c.pf.ok ? c.pf : null;
  const kinds = (await FC.meta.get('siteKinds')) || {};
  const kind = kinds[FC.baseOf(c.site)] || '';
  // The portal's drop-down choices (the team lead's screenshots, 2026-11-25), so the card says exactly which to pick.
  const useKind = c.use || FC.useOf(c);
  const sells = !!(pf && pf.sells && (pf.sells.product || pf.sells.cart || pf.sells.price));
  const commercial = useKind === 'shop' || sells || kind === 'company';
  const editorial = !commercial && ['nonprofit', 'university', 'gov', 'church', 'person', 'celeb', 'ugc'].includes(kind);
  const pub = p ? PP_CHECKS.pubDate(p) : null;
  const their = typeof PP_POSTDATE !== 'undefined' ? PP_POSTDATE.ofCopy(c) : null;
  const dmg = PP_CHECKS.damages(pub, reg, undefined, their);
  const imgs = [...new Set([c.img, ...(c.alts || []).filter(u => /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u))].filter(u => /^https?:/.test(u || '')))];
  const page = (c.rp && c.rp.post) || c.url || '';
  const e = typeof entOf === 'function' ? entOf(c.site) || {} : {};
  // Discovery date = when the evidence report was made (the day the team reviews it and enters it
  // in the portal), the same date the report prints. No report yet: today.
  const reps = (await api.storage.local.get('fcReports').catch(() => ({}))).fcReports || [];
  const bare = u => String(u || '').replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
  const rep = [...reps].reverse().find(r => r && r.at && (bare(r.url) === bare(c.url) || bare(r.url) === bare(page)));
  const disc = ntDate(rep ? rep.at : Date.now());
  const note = [
    'Discovered ' + disc + ' by PageProof, ' + NT_METHOD(c).replace(/^./, x => x.toLowerCase()) + '.',
    c.pct != null ? 'Match ' + c.pct + '%' + (c.match === 'same' ? ' (same photo)' : '') + '.' : '',
    e.entity ? 'Company: ' + e.entity + (e.state ? ', ' + e.state : '') + (e.status ? ' (' + e.status + ')' : '') + '.' : '',
    cap && cap.captureId ? 'PageProof capture ' + cap.captureId + (save && save.at ? ', saved ' + ntDate(save.at) : '') + '.' : '',
  ].filter(Boolean).join(' ');
  return {
    artwork: (p && p.name) || c.photoName || '', cert: (reg && reg.va) || '', app: (reg && reg.app) || '',
    discDate: disc, discMethod: 'Reverse Image Search', infDate: their && their.ms ? ntDate(new Date(their.ms).toISOString()) : '', infDateWhy: their && their.ms ? 'When their post went up, ' + PP_POSTDATE.said(their) : '',
    infType: useKind === 'social' ? 'Social Media' : useKind === 'embedded' ? 'Embed' : c.site ? 'Website' : '', domain: FC.baseOf(c.site || ''), page,
    use: commercial ? 'Commercial' : editorial ? 'Editorial' : '', ads: pf ? (pf.ads && pf.ads.length ? 'Yes' : 'No') : '', adsWhy: pf && pf.ads && pf.ads.length ? pf.ads.join(', ') : '',
    sells: pf ? (sells ? 'Yes' : 'No') : '', sellsWhy: sells && pf.sells.price ? 'Price ' + pf.sells.price : '',
    archive: (c.ia && c.ia.url) || '', caseNo: (save && save.caseRef) || '',
    // Statutory: registered or applied, and the window is open. Actual: no number and the 3 months passed.
    damages: dmg.lvl === 'ok' ? 'Statutory' : dmg.lvl === 'bad' ? 'Actual' : 'Cannot Determine Damages',
    damagesWhy: dmg && dmg.title ? dmg.title : '',
    images: imgs, note, screengrab: (save && save.file) || '',
  };
}
// [key, the portal's label, what to show when PageProof doesn't know it]
const NT_PORTAL = [
  ['artwork', 'Artwork', 'Pick the photo in the portal'],
  ['discDate', 'Discovery Date', ''], ['discMethod', 'Discovery Method', ''],
  ['infDate', 'Date of Infringement', 'Check the date on their page'], ['infType', 'Infringement Type', 'Other'],
  ['domain', 'Infringing Domain', ''], ['page', 'Infringement Page URL', ''],
  ['use', 'Infringer Use', 'Commercial or Editorial: no shop or product found. Set the kind of site on this tab to help'], ['ads', 'Paid Ads', 'Their page not read yet'], ['sells', 'Sells Product', 'Their page not read yet'],
  ['archive', 'Archive URL', 'None made'], ['caseNo', 'Agency Case #', 'Not on a saved capture yet'], ['damages', 'Damages', 'Publish date not known'],
  ['images', 'Infringing Image Url', 'No picture link'], ['note', 'Note', ''],
];
// The legal portal's Add Infringement form as Windows 11 rows (calm look batch 19):
// label | value | Copy. A copied line shows "Copied" and the count at the top goes up.
const NT_CP = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="8.5" height="8.5" rx="1"/><path d="M3 10.5V2.5h8"/></svg>';
const NT_OK = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.6 8.3 2.2 2.1 4.6-4.8"/></svg>';
const ntCopiedKeys = id => { if (!NT.copied || NT.copied.id !== id) NT.copied = { id, keys: new Set() }; return NT.copied.keys; };
const ntCopyMark = done => done ? `<span class="sx-tag ok">${NT_OK}Copied</span>` : `<span class="btn sm pcbtn">${NT_CP} Copy</span>`;
const ntCopyCount = (n, all) => `${n} of ${all} lines copied. Copy a line, then paste it into the same box in the portal.`;
// All copies review pick 3: remember that portal lines were copied for a copy, so its row on
// To send to legal moves on to Mark sent to legal.
function ntPortalUsed(id) { if (typeof clSet === 'function' && typeof clOf === 'function' && !clOf({ id }).portal) clSet(id, { portal: new Date().toISOString() }).catch(() => {}); }
async function ppPortalCard(c, p, reg) {
  if (!c || c.status !== 'stolen') return '';
  const v = await ntPortalValues(c, p, reg);
  NT.portal = { id: c.id, v };
  const got = ntCopiedKeys(c.id);
  const DROP = { discMethod: 1, infType: 1, use: 1, ads: 1, sells: 1, damages: 1 };
  const sub = k => k === 'ads' && v.adsWhy ? `<small>${esc(v.adsWhy)}</small>` : k === 'sells' && v.sellsWhy ? `<small>${esc(v.sellsWhy)}</small>` : k === 'damages' && v.damagesWhy ? `<small>${esc(v.damagesWhy)}</small>` : k === 'infDate' && v.infDateWhy ? `<small>${esc(v.infDateWhy)}</small>` : k === 'discMethod' ? `<small>${esc(NT_METHOD(c))}</small>` : '';
  const row = (k, label, empty, val, i) => { const key = k + (i != null ? '|' + i : ''); return `<button class="prow${val ? '' : ' empty'}" data-act="pcopy" data-v="${key}" title="${val ? (DROP[k] ? 'Pick this in the drop-down: ' : 'Copy ') + esc(val) : esc(empty)}"${val ? '' : ' disabled'}><span class="pk">${esc(label)}${i != null ? ' ' + (i + 1) : ''}</span><span class="pv">${DROP[k] && val ? '<span class="pick">Drop-down</span>' : ''}${esc(val || empty || 'Not known')}${DROP[k] && val ? sub(k) : ''}</span><span class="pc">${val ? ntCopyMark(got.has(key)) : ''}</span></button>`; };
  const list = NT_PORTAL.flatMap(([k, label, empty]) => k === 'images' ? (v.images.length ? v.images.map((u, i) => [k, label, empty, u, i]) : [[k, label + ' 1', empty, '']]) : [[k, label, empty, v[k]]]);
  const all = list.filter(x => x[3]).length;
  const n = list.filter(x => x[3] && got.has(x[0] + (x[4] != null ? '|' + x[4] : ''))).length;
  return `<section class="pform" id="portalcard">
    <div class="phead"><span class="sx-tt"><b>Add Infringement form</b><span class="pcount">${ntCopyCount(n, all)}</span></span><button class="btn" data-act="pcopyall">${NT_CP} Copy all</button></div>
    <div class="ptl">${list.map(x => row(...x)).join('')}</div>
    <div class="pnote"><span class="pk">Certificate / Application</span><span class="pv">After you pick the artwork, the portal should show <b>Certificate # ${esc(v.cert || '—')}</b> · <b>Application # ${esc(v.app || '—')}</b></span><span class="pc">${!v.cert && !v.app ? '<span class="sx-tag warn">No number in Drive</span>' : ''}</span></div>
    <div class="pnote"><span class="pk">Upload Screengrab</span><span class="pv">${v.screengrab ? `${esc(v.screengrab)} <small>in Downloads › PageProof</small>` : 'Under Infringement Files in the portal'}</span><span class="pc">${v.screengrab ? `<button class="btn sm" data-act="pcopy" data-v="screengrab">${NT_CP} Copy name</button>` : '<span class="sx-tag warn">Capture the page first</span>'}</span></div>
  </section>`;
}
Object.assign(ACTS, {
  pcopy: (v, el) => {
    if (!NT.portal) return;
    const [k, i] = String(v).split('|');
    const val = k === 'images' ? NT.portal.v.images[+i || 0] : NT.portal.v[k];
    const label = k === 'screengrab' ? 'File name' : ((NT_PORTAL.find(f => f[0] === k) || [])[1] || 'It');
    if (!val) return;
    ntCopy(val, label + ' copied');
    if (k === 'screengrab') return;
    ntPortalUsed(NT.portal.id);
    const got = ntCopiedKeys(NT.portal.id);
    got.add(String(v));
    // Show it in place, no redraw, so the panel doesn't jump.
    const card = document.getElementById('portalcard');
    if (!card) return;
    const pc = el && el.querySelector && el.querySelector('.pc');
    if (pc) pc.innerHTML = ntCopyMark(true);
    const rows = [...card.querySelectorAll('.ptl .prow:not(.empty)')];
    const cnt = card.querySelector('.pcount');
    if (cnt) cnt.textContent = ntCopyCount(rows.filter(r => got.has(r.dataset.v)).length, rows.length);
  },
  pcopyall: () => {
    if (!NT.portal) return;
    ntPortalUsed(NT.portal.id);
    const v = NT.portal.v;
    ntCopy(NT_PORTAL.map(([k, label]) => k === 'images' ? v.images.map((u, i) => label + ' ' + (i + 1) + ': ' + u).join('\n') || label + ' 1:' : label + ': ' + (v[k] || '')).join('\n'), 'The whole form copied');
  },
});

// ================================================================ 2. Watching
// The Watching page lives in ui/pp-watching.js (calm look).

// ================================================================ 3. Registrations
// 2026-12-02 speed check: Clients and photos read every copied photo from the database on each
// redraw (about a fifth of a second on a big library). The same copies list (nothing new found)
// within a minute reuses that read; registration numbers are still read fresh every time.
let NT_REG_MEMO = null;
async function ntRegRows() {
  const all = await FC.allCopies();
  let by, photos;
  if (NT_REG_MEMO && NT_REG_MEMO.all === all && Date.now() - NT_REG_MEMO.at < 60000) ({ by, photos } = NT_REG_MEMO);
  else {
    const copies = all.filter(c => c.status !== 'removed');
    by = new Map();
    for (const c of copies) { const e = by.get(c.photo) || { copies: 0, stolen: 0, last: '' }; e.copies++; if (c.status === 'stolen') e.stolen++; if ((c.firstSeen || '') > e.last) e.last = c.firstSeen || ''; by.set(c.photo, e); }
    photos = (await FC.DB.getMany('photos', [...by.keys()])).filter(Boolean);
    NT_REG_MEMO = { all, by, photos, at: Date.now() };
  }
  const regs = (await FC.meta.get('regs')) || {};
  const seen = (await FC.meta.get('regSeen')) || {};
  let changed = false;
  const now = new Date().toISOString();
  const rows = photos.map(p => {
    const r = regSync(p, regs);
    const st = r && r.va ? 'va' : r && r.app ? 'app' : 'none';
    const was = seen[p.id];
    // Remember when a photo became registered, to show "Registered lately" for 30 days.
    if (!was || was.st !== st) { seen[p.id] = { st, at: was ? now : '', vaAt: st === 'va' && was && was.st !== 'va' ? now : (was && was.vaAt) || '' }; changed = true; }
    return { p, r, st, vaAt: seen[p.id].vaAt, ...by.get(p.id) };
  });
  if (changed) await FC.meta.set('regSeen', seen);
  return rows;
}
// The Registrations panel is drawn in ui/pp-clients.js (calm look): it lives inside Clients and photos.


// ================================================================ 5. Find the company (the chosen way)
// Names it goes by → brand to company → is it active. The firm only pursues companies that are
// actively registered, so every site gets the firm's own status words, the same ones the firm's
// system uses: Seemingly viable, Not a viable entity, Not checked yet.
const ENT_STATUS = ['Seemingly viable', 'Not a viable entity', 'Not checked yet'];
const ENT_TYPES = ['Company name', 'Seller name (DBA)', 'Individual'];
const ENT_REG = ['Active', 'Inactive', 'Not found'];
const ENT_DMCA = ['Unknown', 'Yes', 'No', 'Not applicable'];
const US_STATES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'District of Columbia', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Puerto Rico', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming', 'Outside the U.S.'];
let PP_ENTS = {};
const entsLoad = () => FC.meta.get('entities').then(e => { PP_ENTS = e || {}; }).catch(() => {});
entsLoad();
async function entSet(base, patch) {
  const all = (await FC.meta.get('entities')) || {};
  const e = { status: 'Not checked yet', ...(all[base] || {}), ...patch, checked: new Date().toISOString() };
  try { e.by = (typeof getName === 'function' ? await getName() : '') || e.by || ''; } catch (x) { /* no name */ }
  all[base] = e; PP_ENTS = all;
  await FC.meta.set('entities', all); FC.touch('entities');
  if (typeof FC.backupSoon === 'function') FC.backupSoon();
  return e;
}
const entOf = site => PP_ENTS[FC.baseOf(site || '')] || null;
const entSoc = c => typeof PP_SOCIAL !== 'undefined' && PP_SOCIAL.isSocial(c.site);
// A Maybe says why (big batch #12): the main reason the photo check isn't sure, in plain words,
// from the numbers kept with the copy. '' when it isn't a Maybe.
function ppMaybeWhy(c) {
  if (!c || c.match !== 'maybe' || !['new', 'later'].includes(c.status)) return '';
  const side = Math.min(c.w || 0, c.h || 0);
  if (c.via === 'library' && !c.full) return 'Matched by its small fingerprint only, while searching another photo. Compare the two pictures.';
  if (c.via === 'credit' && !c.full) return 'Matched by its small fingerprint only, on a page that prints your client\'s credit.';
  if (c.via === 'watch') return 'Matched by its small fingerprint only, on a site you watch.';
  if (c.cover && c.postChk && c.postChk.state === 'seen') return `Your photo is inside the post, behind another picture. That picture lines up ${c.postChk.pct}%. Compare the two.`;
  if (FC.coverOut(c)) return 'The search site\'s picture of this post is plainly a different photo.';
  if (c.cover) return 'The post\'s cover is another picture. Your photo may be inside the post.';
  if (c.scr) return 'Your client\'s photo shows a TV or screen, and their picture is what was on that screen. It is probably the video itself (another frame), not your client\'s photo.';
  if (c.sky) return 'Your client\'s photo is the Sun or the Moon on a plain sky. Everyone\'s photo of it shows the same craters or sunspots, so check the edges, the light and the date.';
  if (c.inset) return 'Their picture shows only one part of your client\'s photo, and could be a sign, poster, screen or flag in it. It may be the artwork, sign, logo or flag itself, not your client\'s photo of it.';
  if (/look-alike frame/.test(c.by || '')) return 'Found in the search of a look-alike frame: maybe the next frame of the shoot.';
  if (c.from === 'preview' && entSoc(c)) {
    const pc = c.postChk;
    if (!pc) return 'Google only shows a small preview of social media posts. PageProof is checking the post\'s own picture next.';
    if (pc.state === 'seen') return `The post's own picture lines up ${pc.pct}%, a little short of sure. Compare the two pictures.`;
    if (pc.state === 'unsure') return 'The post\'s own picture looks close but not clearly the same. Compare the two pictures.';
    return 'Google only shows a small preview of social media posts, and the post itself could not be read (sign in to ' + (/instagram/i.test(c.site || '') ? 'Instagram' : /facebook/i.test(c.site || '') ? 'Facebook' : 'the site') + ' in this browser, or the post is in a private group).';
  }
  if (c.from === 'preview') return 'Only the search site\'s small preview could be checked (their picture would not download).';
  if (side && side < 400) return `Small picture (${side} px), so only a few details could be compared.`;
  if (c.mid != null && c.mid >= 0.6 && c.pct != null && c.pct < 60) return `The middle lines up but only ${c.pct}% of the picture does: their copy is probably cropped tight.`;
  if (c.mid != null && c.mid < 0.4 && c.pct >= 40) return 'The edges line up but the middle doesn\'t: maybe the next frame (same place, people moved).';
  if (c.inl != null && c.inl < 40 && c.pct >= 70) return `Lines up well, but only ${c.inl} matching details were found.`;
  if (c.pct != null && c.pct < 50) return `Only ${c.pct}% of the picture lines up: cropped, edited, or another photo of the same scene.`;
  return 'Parts line up, but not clearly enough to be sure.';
}
const ppMaybeLine = c => { const w = FC.coverOut(c) ? '' : ppMaybeWhy(c); return w ? `<div class="l4 mwhy"><span class="tag warn">Why Maybe</span> <span class="faint">${esc(w)}</span></div>` : ''; };
// Copies found: the row tags, the order, and the Ready for legal line.
// 4.121: one row per page for frames of one shoot (FC.foldFrames).
function ppFrameTag(c) {
  const n = c && c.frames && c.frames.length;
  return n ? `<span class="tag grey" title="This page also matched ${n === 1 ? 'another frame' : n + ' other frames'} of the same shoot. This row shows the best match; one answer is enough.">+${n} other frame${n === 1 ? '' : 's'}</span>` : '';
}
function ppRowTags(c) {
  let h = '';
  if (c.via === 'credit') h += '<span class="tag blue" title="Found because the page prints your client\'s photo credit (Credit search)">Found by credit search</span>';
  if (c.via === 'watch') h += '<span class="tag blue" title="A new post on a site or account you marked Stolen before (Watching)">Found by the watch list</span>';
  h += ppFrameTag(c);
  if (c.scr) h += '<span class="tag grey" title="Your client\'s photo shows a TV or screen (for example a courtroom video call), and their picture is what was on that screen: probably the video itself, not your client\'s photo. Never called Same.">Photo of a screen</span>';
  if (c.sky) h += '<span class="tag grey" title="Your client\'s photo is the Sun or the Moon on a plain sky. Thousands of people photograph the same Moon and the same eclipse, and their photos line up with each other. Never called Same.">Sun or Moon photo</span>';
  if (c.inset) h += '<span class="tag grey" title="What lines up is one small part of your client\'s photo, like a poster, a sign, a logo, a flag, a banner or artwork on a screen. Their picture may be that artwork itself. Never called Same.">Artwork or sign</span>';
  if (c.via === 'library') h += '<span class="tag blue" title="Spotted while PageProof searched a different photo: its small fingerprint matched this photo and the photo check agreed (whole library check).">Found while searching another photo</span>';
  const e = !entSoc(c) && entOf(c.site);
  if (!(e && e.status === 'Seemingly viable')) h += ppCoTag(c);
  if (e && e.status === 'Seemingly viable') h += `<span class="tag ok" title="${esc(e.entity || 'The company')} is actively registered${e.state ? ' in ' + esc(e.state) : ''}">✓ Seemingly viable</span>`;
  if (e && e.status === 'Not a viable entity') h += '<span class="tag bad" title="No actively registered company was found behind this site">Not a viable entity</span>';
  return h;
}
// Entity finder (2026-12-17, Ben: "make them a better priority or give a tag"): the company named behind a
// copy. Social: the owner company from the profile or Facebook Page transparency. Website: the company
// you settled on in Find the company, else the owner its pages name (never hosting, SEO or law firms).
function ppCoOf(c) {
  if (!c) return null;
  if (entSoc(c)) { const i = typeof infoOf === 'function' ? infoOf(c) : null; return i && i.company ? { n: i.company, why: 'Named on the account' + (/facebook/.test(c.site || '') ? ' or its Facebook Page transparency' : ''), src: 'The account' } : null; }
  const e = entOf(c.site);
  if (e && e.status === 'Not a viable entity') return null;
  return FC.siteCompany ? FC.siteCompany(FCD && FCD.facts ? FCD.facts.get(c.site) : null, e) : null;
}
function ppCoTag(c) {
  let co = ppCoOf(c);
  // 2026-12-23: only Google's list of ad sellers names someone: a lead, so it says what it is.
  if (!co && c && !entSoc(c) && !ppEntLow(c) && FCD && FCD.facts) co = ppAdLead(FCD.facts.get(c.site));
  if (!co) return '';
  const n = co.n.length > 42 ? co.n.slice(0, 40) + '…' : co.n;
  if (co.ad) return `<span class="tag blue" title="${esc(co.n + ': ' + co.why + '. ' + co.src + '. A name to check, it can be a company or a person.')}">Ads paid to: ${esc(n)}</span>`;
  return `<span class="tag ok" title="${esc(co.n + ': ' + co.why + (co.src ? ' (' + co.src + ')' : '') + (co.q ? '. “' + co.q + '”' : ''))}">Company: ${esc(n)}</span>`;
}
const ppAdLead = f => { const a = f && FC.siteAdName ? FC.siteAdName(f) : null; return a ? { ...a, ad: true } : null; };
const ppEntLow = c => !entSoc(c) && (entOf(c.site) || {}).status === 'Not a viable entity';
function ppEntLegal(c) {
  if (entSoc(c)) return null;
  const e = entOf(c.site) || {};
  if (e.status === 'Seemingly viable') return [true, 'Company found and active' + (e.entity ? ' (' + e.entity + (e.state ? ', ' + e.state : '') + ')' : ''), ''];
  if (e.status === 'Not a viable entity') return [false, 'Not a viable entity: no actively registered company found', 'who'];
  return [false, 'Company behind the site not found yet', 'who'];
}

// 5a: every name the site goes by, where it came from, brand or company.
// 2026-12-17 (entity finder picks 1-7): each name also says what it is to the site (likely owner,
// maybe the owner, ™ brand mark, their lawyer, service company) and shows the sentence it came from.
// Service companies (hosting, web design / SEO, payments, ads) are greyed and sorted last.
const IS_CO = /\b(LLC|L\.L\.C\.|Inc\.?|Incorporated|Ltd\.?|Limited|Corp\.?|Corporation|Co\.|Company|LLP|PLLC|PLC|LP|L\.P\.|LLLP|P\.C\.|P\.A\.|L\.C\.|GmbH|Holdings)$/i;
const ENT_TAG = { owner: ['blue', 'Likely owner'], maybe: ['blue', 'Maybe the owner'], brand: ['blue', '™ brand mark'], law: ['warn', 'Their lawyer'], service: ['grey', 'Service company'], company: ['', ''] };
function ntNames(f, base) {
  const src = n => (f.nameFrom || {})[n] || ((f.clues || []).find(c => String(c.value).includes(n)) || {}).src || (n === f.registrant ? 'Domain records' : n === f.fbCompany ? 'Facebook Page transparency' : 'The site');
  const ents = f.ents || [];
  const entOf = n => ents.find(e => e.n === n);
  const side = ents.filter(e => e.role === 'law' || e.role === 'service');
  // A company the pages only mention (a supplier, a partner) is listed, but isn't taken for the site's own.
  const said = ents.filter(e => e.role === 'company' && !(f.names || []).includes(e.n));
  const names = [...new Set([...(f.names || []).filter(n => !side.some(e => e.n === n)), f.fbCompany, f.siteName, ...said.map(e => e.n)].filter(Boolean)), ...side.map(e => e.n)].slice(0, 24);
  const svcN = side.filter(e => e.role === 'service').length;
  const enc = encodeURIComponent;
  const rows = names.map(n => {
    const e = entOf(n), role = e ? e.role : '';
    if (role === 'service' && NT.hideSvc) return '';
    const co = IS_CO.test(n.trim().replace(/[™®]/g, ''));
    const t = ENT_TAG[role] || ['', ''];
    const tag = role === 'brand' ? `<span class="tag blue" title="${esc(e.mark === 'dba' ? 'The site says it trades under this name' : 'Shown with a ' + (e.mark || '™') + ' mark: a brand. Search it in the USPTO to find the company that owns it.')}">${e.mark === 'dba' ? 'Trades as' : (e.mark || '™') + ' brand mark'}</span>`
      : role === 'service' ? `<span class="tag grey" title="Works for the site (hosting, web design, SEO, payments, ads). Not the owner.">Service company</span>`
      : said.includes(e) ? '<span class="tag grey" title="A page on the site mentions this company. Nothing says it runs the site.">Only mentioned</span>'
      : t[1] ? `<span class="tag ${t[0]}">${t[1]}</span>` : '';
    const kind = role === 'law' ? '' : `<span class="tag ${co ? 'ok' : 'grey'}">${co ? 'company' : 'brand or DBA'}</span>`;
    const from = n === f.fbCompany && f.fbInfo ? 'Facebook Page transparency' : e ? e.src : n === f.siteName && !(f.names || []).includes(n) ? 'The site\'s own name' : src(n);
    return `<tr class="${role === 'service' ? 'entsvc' : ''}"><td style="min-width:0"><b>${esc(n)}</b> ${tag} ${kind}<div class="faint" style="font-size:12px">From: ${esc(from)}</div>${e && e.q ? `<div class="entq">“${esc(e.q)}”</div>` : ''}</td>
      <td class="row" style="gap:6px;justify-content:flex-end;flex-wrap:wrap">${co ? '' : `<a class="btn ghost sm" target="_blank" rel="noreferrer" href="https://tmsearch.uspto.gov/search/search-results?query=${enc(n.replace(/[™®]/g, ''))}">USPTO ↗</a>`}<a class="btn ghost sm" target="_blank" rel="noreferrer" href="https://opencorporates.com/companies?q=${enc(n.replace(/[™®]/g, ''))}">OpenCorporates ↗</a>${role === 'service' || role === 'law' ? '' : `<button class="btn sm" data-act="entuse" data-v="${esc(base)}|${esc(n)}|${co ? 'Company name' : 'Seller name (DBA)'}">Use this name</button>`}</td></tr>`;
  }).join('') + (svcN ? `<tr><td colspan="2"><span class="faint" style="font-size:13px">${plural(svcN, 'service company', 'service companies')} ${NT.hideSvc ? 'hidden' : 'greyed out and sorted last'}. They work for the site, they don't own it.</span> <button class="btn ghost sm" data-act="whosvc">${NT.hideSvc ? 'Show them' : 'Hide them'}</button></td></tr>` : '');
  const fb = (f.social || []).find(u => /facebook\.com/i.test(u));
  const fi = f.fbInfo;
  const fbLine = fi ? (fi.ok ? `<div class="clue entfb"><b>Facebook Page transparency${fi.company ? '' : ': no owner named'}</b><span>${esc([fi.company ? 'Confirmed Page owner: ' + fi.company : '', fi.address, fi.created ? 'Page created ' + fi.created : '', fi.country ? 'People who manage it are in ' + fi.country : '', (fi.oldNames || []).length ? 'Old names: ' + fi.oldNames.join(', ') : ''].filter(Boolean).join(' · ') || 'Facebook shows no owner details for this page.')}</span><span class="faint" style="font-size:12px">From: ${esc(String(fi.url || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, ''))}/about_profile_transparency · read ${esc(fmtDate(fi.at))}</span></div>`
    : `<div class="clue entfb"><b>Facebook Page transparency</b><span>Facebook didn't show the page (${esc(fmtDate(fi.at))}). Log in to Facebook in this browser, then press Read again.</span></div>`) : '';
  return `<section class="card pad" style="display:flex;flex-direction:column;gap:10px" id="whoNames"><div class="row"><h2 style="margin:0">Step 1 · Names it goes by</h2><span class="tag blue" style="margin-left:auto">${plural(names.length, 'name')}</span></div>
    <p class="muted" style="margin:0;font-size:14px">Read for you from the footer, Terms, Privacy, About and Contact pages, the site's own data, the domain record and their Facebook page. A brand or DBA is not a company yet: search it in OpenCorporates and the USPTO until a registered company turns up.</p>
    ${rows ? `<div style="overflow-x:auto"><table class="ntt">${rows}</table></div>` : '<p class="faint" style="margin:0">No name found on the site itself. Try the social pages and Google below.</p>'}
    ${fbLine}
    <div class="row" style="gap:8px;flex-wrap:wrap">${fb ? `<button class="btn${fi ? ' ghost' : ''}" data-act="whofb" data-v="${esc(base)}|${esc(fb)}"${NT.fbBusy ? ' disabled' : ''}>${NT.fbBusy ? 'Reading their Facebook page…' : fi ? 'Read their Facebook page again' : 'Read their Facebook Page transparency now'}</button>` : ''}<input class="sinput" style="flex:1 1 220px" placeholder="Found another name? Type it and press Enter" data-act="whoaddname" data-v="${esc(base)}" aria-label="Add a name"></div>
    ${fb && !fi ? '<span class="faint" style="font-size:12px">PageProof reads it by itself soon, in a quiet tab of your own browser (you need to be logged in to Facebook).</span>' : ''}</section>`;
}
// 2026-12-23 (Ben's pick 2): who Google pays the site's ad money to, from Google's own public list
// (adowners.js). Shown only for a site with a Google ad number. A lead to check, never an answer.
async function ntAds(f, base) {
  if (typeof PP_ADS === 'undefined') return '';
  const ids = PP_ADS.idsOf(f); if (!ids.length) return '';
  const i = await PP_ADS.info();
  if (i.date && f.adsOf !== i.date) { await PP_ADS.fill(f).catch(() => {}); }   // the list is newer than this site's answer
  const where = x => x.how === 'page' ? 'its number is on the site\'s pages' : 'its number is in the site\'s ads.txt file, as the site\'s own account';
  const card = (inner, cls = '') => `<section class="card pad${cls}" style="display:flex;flex-direction:column;gap:10px" id="whoAds"><div class="row"><h2 style="margin:0">Who gets the ad money</h2><span class="tag blue" style="margin-left:auto">Google ads</span></div>${inner}</section>`;
  const nums = `<span class="mono">${ids.slice(0, 6).map(x => esc(x[0])).join(' · ')}${ids.length > 6 ? ' and ' + (ids.length - 6) + ' more' : ''}</span>`;
  if (!i.date) return card(`<p class="muted" style="margin:0;font-size:14px">This site shows Google ads. Google has a public list that can name who is paid for them. PageProof downloads it by itself while Keep searching runs (about 107 MB, once a week).${i.err ? ' Last try failed: ' + esc(i.err) : ''}</p><div class="row"><button class="btn" data-act="adsnow"${PP_ADS.busy() ? ' disabled' : ''}>${PP_ADS.busy() ? 'Downloading…' : 'Download the list now'}</button></div>`);
  // One row per name: a site can have several numbers in the same name.
  const by = new Map();
  for (const x of f.ads || []) if (x.n) { const k = x.t + '|' + x.n.toLowerCase(); if (!by.has(k)) by.set(k, { ...x, all: [] }); by.get(k).all.push(x.id); }
  const all = [...by.values()], work = all.filter(x => x.t !== 'P'), best = FC.siteAdName(f);
  const mine = all.filter(x => x.t === 'P').sort((a, b) => (best ? (b.n === best.n) - (a.n === best.n) : 0));
  const row = x => { const co = IS_CO.test(x.n), q = encodeURIComponent(x.n);
    return `<div class="clue whoad"><b style="font-size:17px;overflow-wrap:anywhere">${esc(x.n)}</b><span class="faint" style="font-size:12px">From Google's public list of ad sellers (${esc(day(i.date))}): ${where(x)}, <span class="mono">${esc(x.all.slice(0, 3).join(', '))}</span>${x.d ? '. Website on the list: ' + esc(x.d) : ''}</span>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px"><button class="btn sm primary" data-act="entuse" data-v="${esc(base)}|${esc(x.n)}|${co ? 'Company name' : 'Seller name (DBA)'}">Use as the company</button><a class="btn sm" target="_blank" rel="noreferrer" href="https://opencorporates.com/companies?q=${q}">Check if it is active ↗</a><button class="btn sm" data-act="copytext" data-v="${esc(x.n)}">Copy</button></div></div>`; };
  const day = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const svc = work.length ? `<span class="faint" style="font-size:13px">${esc(work.slice(0, 4).map(x => x.n).join(', '))}: ${work.length === 1 ? 'an ad company that sells' : 'ad companies that sell'} ads for many websites, not the owner.</span>` : '';
  if (!mine.length) return card(`<p class="muted" style="margin:0;font-size:14px">${work.length ? 'Google\'s public list names no owner for this site\'s ad number.' : 'Google\'s public list doesn\'t show a name for this site\'s ad number. About 7 in 10 accounts keep it private.'} ${nums}</p>${svc}`);
  return card(`<p class="muted" style="margin:0;font-size:14px">${mine.length === 1 ? 'Google pays this site\'s ad money to this account name.' : 'The site\'s ad accounts are in ' + mine.length + ' different names' + (best ? '. The one whose number is on its pages comes first.' : ', so none of them is picked for you.')} It is a name to check: it can be a company, a person, or someone who runs the ads for the owner.</p>${mine.slice(0, 6).map(row).join('')}${svc}`);
}
// 5b: the checklist, in three steps. Old ticks keep their keys.
async function ntResearch(w, f, base, name, q) {
  const enc = encodeURIComponent, e = PP_ENTS[base] || {};
  const ent = e.entity || q;
  const fb = (f.social || []).find(u => /facebook\.com/i.test(u));
  const g = t => 'https://www.google.com/search?q=' + enc(t);
  const stages = [
    ['Step 1 · Names it goes by', [
      ['pages', 'Footer, Terms, Privacy and About pages', 'Who runs the site, an address, "operated by…"', 'https://' + base],
      ['owners', 'Already known?', 'Site owners and other sites you checked with the same names', '#owners'],
      ['social', 'Their social media pages', 'A location, an owner, a company in the bio', fb || g('"' + q + '" facebook OR instagram OR linkedin')],
      ['fbt', 'Facebook Page transparency', 'Facebook often names the page owner company here', fb ? fb.replace(/\/+$/, '') + '/about_profile_transparency' : g('"' + q + '" facebook')],
      ['google', 'Google, "exact phrase"', 'Owners, editors, emails', g('"' + base + '" owner OR "owned by" OR "operated by"' + (f.emails && f.emails[0] ? ' OR "' + f.emails[0] + '"' : ''))],
      ['linkedin', 'LinkedIn', 'People who work there', 'https://www.linkedin.com/search/results/companies/?keywords=' + enc(q)],
      ['whois', 'Who registered the domain', 'whois.com and the official ICANN record', 'https://www.whois.com/whois/' + enc(base)],
      ['archive', 'Old pages on archive.org', 'Addresses and names the site has since removed', 'https://web.archive.org/web/*/' + enc(base) + '/*contact*'],
    ]],
    ['Step 2 · Brand to company', [
      ['justia', 'Trademark search (Justia)', 'Often shows the owner company, its address and state', 'https://trademarks.justia.com/search?q=' + enc(q)],
      ['uspto', 'USPTO trademarks', 'The owner line names the real company behind a brand', 'https://tmsearch.uspto.gov/search/search-results?query=' + enc(f.siteName || name || base.split('.')[0])],
      ['opencorp', 'OpenCorporates', 'Companies registered with this name or DBA', 'https://opencorporates.com/companies?q=' + enc(ent)],
      ['sec', 'SEC EDGAR', 'When it looks like a real, bigger business', 'https://www.sec.gov/cgi-bin/browse-edgar?company=' + enc(ent) + '&owner=include&action=getcompany'],
      ['muck', 'Muck Rack', 'For the article\'s author', 'https://muckrack.com/'],
    ]],
    ['Step 3 · Is it active? (once you know the company\'s name)', [
      ['state', 'State business search' + (e.state && e.state !== 'Outside the U.S.' ? ' (' + e.state + ')' : ''), 'Active or not, the entity number and the registered agent', g('"' + ent + '" ' + (e.state && e.state !== 'Outside the U.S.' ? e.state + ' ' : '') + 'secretary of state business entity search')],
      ['courts', 'Past lawsuits', 'Court records that name the company', 'https://www.courtlistener.com/?q=' + enc('"' + ent + '"')],
      ['dmca', 'DMCA designated agent directory', 'Is the site registered for safe harbor?', 'https://dmca.copyright.gov/osp/'],
      ['delaware', 'Delaware business search (always last)', 'Many companies are formed in Delaware', 'https://icis.corp.delaware.gov/ecorp/entitysearch/namesearch.aspx'],
    ]],
  ];
  const ticks = ((await FC.meta.get('research')) || {})[base] || [];
  const all = stages.flatMap(s => s[1]), done = all.filter(x => ticks.includes(x[0])).length;
  return `<section class="card pad" style="display:flex;flex-direction:column;gap:8px"><div class="row"><h2>Research steps</h2><span class="tag ${done === all.length ? 'ok' : 'blue'}" style="margin-left:auto">${done} of ${all.length} done</span></div>
    <p class="muted" style="margin:0;font-size:14px">Try every channel before choosing the company. Tick each one when it's done. Ticks are saved for ${esc(base)}.</p>
    ${stages.map(([t, steps]) => `<div class="dsh" style="margin-top:6px">${esc(t)}</div>${steps.map(([k, tt, d, u]) => `<div class="rstep${ticks.includes(k) ? ' done' : ''}"><input type="checkbox" id="rs-${k}" data-act="rstep" data-v="${esc(base)}|${k}" ${ticks.includes(k) ? 'checked' : ''} aria-label="${esc(tt)} done"><label for="rs-${k}"><b>${esc(tt)}</b><span class="muted">${esc(d)}</span></label><a class="btn ghost sm" href="${u.startsWith('#') ? esc(u) : safeUrl(u)}"${u.startsWith('#') ? '' : ' target="_blank" rel="noreferrer"'}>Open${u.startsWith('#') ? '' : ' ↗'}</a></div>`).join('')}`).join('')}
  </section>`;
}
// 5c: the company card, with the firm's own fields.
async function ntEntityCard(base, f) {
  const e = { status: 'Not checked yet', nameType: 'Company name', regStatus: '', dmca: 'Unknown', ...(PP_ENTS[base] || {}) };
  const inp = (k, label, ph) => `<label class="efld"><span>${label}</span><input class="sinput" data-act="entset" data-v="${esc(base)}|${k}" value="${esc(e[k] || '')}" placeholder="${esc(ph || '')}"></label>`;
  const sel = (k, label, opts) => `<label class="efld"><span>${label}</span><select class="sinput" data-act="entset" data-v="${esc(base)}|${k}"><option value="">Pick one…</option>${opts.map(o => `<option${e[k] === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  const tone = { 'Seemingly viable': 'ok', 'Not a viable entity': 'bad', 'Not checked yet': 'grey' };
  const n = (await FC.allCopies()).filter(c => c.status !== 'removed' && FC.baseOf(c.site) === base).length;
  return `<section class="card pad" style="display:flex;flex-direction:column;gap:12px" id="entCard"><div class="row" style="flex-wrap:wrap;gap:8px"><h2 style="margin:0">The company behind ${esc(base)}</h2><span class="tag ${tone[e.status]}" style="margin-left:auto">${esc(e.status)}</span></div>
    <p class="muted" style="margin:0;font-size:14px">Fill this in as you find it. The status shows on ${plural(n, 'copy', 'copies')} from this site, and Ready for legal needs "Seemingly viable". Copies on a site that is "Not a viable entity" go to the bottom of Copies found.</p>
    <div class="efields">${sel('nameType', 'Entity name type', ENT_TYPES)}${inp('entity', 'Entity name', 'Example Media LLC')}${inp('other', 'Other names (DBA)', 'Brands it trades as')}${sel('state', 'State of incorporation', US_STATES)}${inp('number', 'Entity number', 'From the state registry')}${sel('regStatus', 'State registry says', ENT_REG)}${inp('agent', 'Registered agent', '')}${inp('phys', 'Physical address', '')}${inp('svc', 'Service address', '')}${sel('dmca', 'DMCA agent registered', ENT_DMCA)}</div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><b style="font-size:14px">Infringer status:</b>${ENT_STATUS.map(s => `<button class="btn sm${e.status === s ? ' primary' : ''}" aria-pressed="${e.status === s}" data-act="entstatus" data-v="${esc(base)}|${esc(s)}">${esc(s)}</button>`).join('')}</div>
    ${e.regStatus === 'Active' && e.status !== 'Seemingly viable' ? '<div class="banner info" style="padding:10px 12px"><span>The state registry says Active. If everything else checks out, mark it Seemingly viable.</span></div>' : ''}
    ${(e.regStatus === 'Inactive' || e.regStatus === 'Not found') && e.status === 'Seemingly viable' ? '<div class="banner warn" style="padding:10px 12px"><span>The state registry doesn\'t show an active company, but the status says Seemingly viable. Check it again.</span></div>' : ''}
    <div class="row" style="gap:8px;flex-wrap:wrap"><input class="sinput" id="regUrl" style="flex:1 1 260px" placeholder="Paste the state registry page's address to capture it as evidence" aria-label="State registry page address"><button class="btn" data-act="entcap">${ic('capture', 16)} Capture the registry page</button></div>
    <span class="faint" style="font-size:12px">${e.checked ? 'Last changed ' + esc(fmtDate(e.checked)) + (e.by ? ' by ' + esc(e.by) : '') + '. ' : ''}If the registry page has no address of its own (a search result), open it and press PageProof's Capture button on it instead.</span></section>`;
}
Object.assign(ACTS, {
  entset: async (v, el) => { const i = v.indexOf('|'); await entSet(v.slice(0, i), { [v.slice(i + 1)]: String(el.value || '').trim() }); render(true); },
  entstatus: async v => { const i = v.indexOf('|'); const e = await entSet(v.slice(0, i), { status: v.slice(i + 1) }); toast(v.slice(0, i) + ': ' + e.status + '.'); if (typeof dropFC === 'function') dropFC(); render(true); },
  entuse: async v => { const [base, n, t] = v.split('|'); await entSet(base, { entity: n, nameType: t }); toast('"' + n + '" is now the entity name. Check it in the state registry.'); render(true); const c = document.getElementById('entCard'); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); },
  entcap: async () => {
    const u = ((document.getElementById('regUrl') || {}).value || '').trim();
    if (!/^https?:\/\//i.test(u)) return toast('Paste the registry page\'s address first (it starts with https://).');
    await api.runtime.sendMessage({ type: 'captureUrl', url: u }).catch(() => {});
    toast('Opening the registry page to capture it…');
  },
  whoaddname: async (v, el) => {
    const n = String(el.value || '').trim(); if (n.length < 2) return;
    const f = await FC.facts(v) || await FC.facts(state.who && state.who.site);
    if (!f) return toast('Read the site first.');
    f.names = [...new Set([...(f.names || []), n])]; (f.nameFrom = f.nameFrom || {})[n] = 'Added by you';
    await FC.DB.put('sites', f); render(true);
  },
  whofb: async v => {
    const i = v.indexOf('|'), base = v.slice(0, i);
    const site = (state.who && state.who.site) || base;
    NT.fbBusy = true; render(true);
    try {
      const fi = await FC.readSiteFacebook((await FC.facts(site)) ? site : base, true);
      toast(!fi ? 'That Facebook link could not be read.' : fi.company ? 'Facebook says the page owner is ' + fi.company + '.' : fi.ok ? 'Facebook doesn\'t name a page owner for this page.' : 'Facebook didn\'t show the page. Log in to Facebook in this browser, then try again.');
    } catch (e) { toast(e && e.paced ? 'Facebook is resting for a while. Try again later.' : 'Facebook could not be read.'); }
    NT.fbBusy = false; render(true);
  },
  whosvc: () => { NT.hideSvc = !NT.hideSvc; render(true); },
});
