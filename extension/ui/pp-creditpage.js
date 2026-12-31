// Copies found › Credit search, one page (Ben's picks 1 to 12, 2026-12-30): search on top, the pages to
// review in a list on the left, one page at a time large on the right with its answers, the first
// publication and the days left of the 3 months. Photo and video clients together. The client card slides
// in from the side. The searching is PP_VIDEO and PP_WATCH; nothing here decides for you.
Object.assign(VS, { all: true, sort: 'days', type: 'all', sel: '', hold: '', open: {}, card: false, flt: false, miss: false, pickOn: false, tick: new Set(), max: 60, ord: null, show: [] });
const CS_KIND = { embed: 'Their own post on the page', same: 'Same picture', own: 'Own player, credits them', credit: 'Credits them', nophoto: 'Credit, no photo found', maybe: 'Maybe the same picture', name: 'Name only', unread: 'Would not open' };
const CS_KINDS = ['embed', 'same', 'own', 'credit', 'nophoto', 'maybe', 'name', 'unread'], CS_DOT = { embed: '', own: '', same: '', credit: 'w', nophoto: 'w', maybe: 'w' };
const CS_SORT = [['days', 'Fewest days left'], ['pub', 'Newest page'], ['at', 'Found last']];
const CS_PUB = [['m2', 'Past 2 months'], ['m3', '3 months'], ['y', 'Year'], ['any', 'Any time']];
const csKey = k => `<kbd class="cs-k" aria-hidden="true">${k}</kbd>`;
const csWatchId = 'pageproof-credit-queue';

// The client's video was posted on this day; 3 months later the time to register in time is up.
function csClock(fp) {
  if (!fp || !fp.at) return null;
  const e = new Date(fp.at), day = e.getDate(); e.setDate(1); e.setMonth(e.getMonth() + 3); e.setDate(Math.min(day, new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate()));
  return { at: fp.at, end: +e, left: Math.ceil((e - Date.now()) / 864e5) };
}
// Pages that ask for an answer: not the ones that only mention a name, or would not open.
const csAsks = o => o.x.st === 'new' && !o.out && o.x.kind !== 'name' && o.x.kind !== 'unread' && PP_VIDEO.inTime(o.x, VS.pub);
const csLeft = o => o.x.kind === 'unread' ? '' : !o.clk ? '<span class="cs-dl m">Date not known</span>' : o.clk.left > 0 ? `<span class="cs-dl${o.clk.left < 60 ? ' w' : ''}">${plural(o.clk.left, 'day')} left</span>` : '<span class="cs-dl m">3 months passed</span>';

// Every client and every page, once for each drawing.
async function csData() {
  const videos = (await PP_VIDEO.clients()).slice().sort((a, b) => a.name.localeCompare(b.name)), people = await crPhotoClients(), C = new Map(), L = [];
  for (const c of videos) C.set(c.id, { c, n: 0, all: 0 });
  for (const p of people) C.set('p:' + p.name, { c: { id: 'p:' + p.name, name: p.name, photo: 1, rec: p }, n: 0, all: 0 });
  await PP_VIDEO.listsReady(); await vsClipsOf(videos.map(c => c.id));
  const before = await vsBefore();
  const add = (x, c, s) => { const fp = PP_VIDEO.firstPub(x, VS_CLIPS.get(c.id)), n = ((s && s.n) || 0) + (PP_SOCIAL.isSocial(x.site) ? 0 : before.get(FC.baseOf(x.site)) || 0); L.push({ x, c, v: c.id + '|' + x.k, s: s || {}, out: x.st === 'new' ? (s && s.out) || '' : '', n, fp, clk: csClock(fp) }); };
  for (const c of videos) { const items = (await PP_VIDEO.results(c.id)).items, S = await PP_VIDEO.sift(c, items); for (const [k, x] of Object.entries(items)) add(x, c, S.get(k)); }
  const np = await PP_WATCH.noPhoto(); if (np.length && typeof PP_BAD !== 'undefined') await Promise.race([PP_BAD.prepare(np.map(x => x.site).filter(Boolean)), new Promise(q => setTimeout(q, 3000))]).catch(() => {});
  for (const x of np) {
    const id = 'p:' + x.client; if (!C.has(id)) { if (x.st === 'new') continue; C.set(id, { c: { id, name: x.client, photo: 1, rec: null }, n: 0, all: 0 }); }
    const c = C.get(id).c, ac = PP_VIDEO.acctOf(x), okd = PP_SOCIAL.isSocial(x.site) ? !!ac && !!FC.acctApproved(ac, c.rec) : RS_LISTS.isAllowed(x.site, x.url) || ((c.rec && c.rec.licensed) || []).some(q => FC.baseOf(q) === FC.baseOf(x.site));
    add(x, c, { out: okd ? 'ok' : PP_WATCH.leftOut(x.site, x.url) ? 'hidden' : '' });
  }
  for (const o of L) { const q = C.get(o.c.id); q.all++; if (csAsks(o)) q.n++; }
  return { videos, people, C, L };
}
// The searches running now, in this tab or in another one.
async function csRuns() {
  const v = PP_VIDEO.live() || await PP_VIDEO.runInfo(), p = PP_WATCH.live() || await PP_WATCH.runInfo();
  return { v: v && !v.end && await PP_VIDEO.isLive() ? v : null, p: p && !p.end && (PP_WATCH.live() || await PP_WATCH.runActive()) ? p : null, q: (await api.storage.local.get('csQueue')).csQueue || [] };
}
const csFound = r => PP_VIDEO.KINDS.reduce((a, k) => a + ((r.got || {})[k] || 0), 0);

// ---------------------------------------------------------------- pick 7: the running search, one slim line
function csRunLine(R) {
  const wait = r => { const s = Math.ceil((r.waitUntil - Date.now()) / 1000); return s > 0 ? `, next in ${s} seconds` : ''; };
  const line = (who, f, bits, n, stop) => `<div class="cs-run"><b>Searching ${esc(who)}</b><span class="vs-bar"><i style="width:${Math.max(2, Math.round(f * 100))}%"></i></span>${bits.join('')}<b>${n}</b><button class="btn kbtn" data-act="csstop"${stop ? ' disabled' : ''}>${CRI.stop}${stop ? 'Stopping…' : 'Stop'}</button></div>`;
  let h = '';
  if (R.v) {
    const r = R.v, eng = PP_VIDEO.ENGINES.map(e => { const l = r.tasks.filter(t => t.e === e), d = l.filter(t => t.s === 'done').length, bad = l.some(t => t.s === 'rest'); return !l.length ? '' : `<span>${vsDot(d === l.length ? '' : 'w')} ${VS_ENG[e][2]} ${d === l.length ? 'done' : bad ? 'asked for a robot check, so it rests' : d + ' of ' + l.length + (e === 'google' ? wait(r) : '')}</span>`; });
    const all = r.tasks.length + Math.max(r.total, r.read), at = r.tasks.filter(t => t.s === 'done').length + r.read;
    h += line(r.client, all ? at / all : 0, [...eng, `<span class="vs-m">${r.read} of ${plural(Math.max(r.total, r.read), 'page')} opened</span>`], csFound(r) + ' found so far', r.stop);
  }
  if (R.p) {
    const r = R.p, all = (r.words || 0) + Math.max(r.pages || 0, r.read || 0), at = (r.wDone || 0) + (r.read || 0);
    h += line(r.client, all ? at / all : 0, [`<span>${vsDot((r.wDone || 0) >= r.words ? '' : 'w')} Google and Bing ${(r.wDone || 0) >= r.words ? 'done' : `${r.wDone || 0} of ${plural(r.words || 0, 'wording')}${wait(r)}`}</span>`, `<span class="vs-m">${r.read || 0} of ${plural(Math.max(r.pages || 0, r.read || 0), 'page')} opened</span>`], `${plural(r.found || 0, 'copy', 'copies')}, ${r.nomatch || 0} without a photo`, r.stop);
  }
  return h ? `<section class="card" id="csRun" aria-label="Searching now">${h}${R.q.length ? `<p class="vs-m">Then ${plural(R.q.length, 'more client')}. Keep this PageProof tab open.</p>` : ''}</section>` : '<section id="csRun" hidden></section>';
}
let CS_T = null, CS_N = -1;
function csWatch() {
  clearInterval(CS_T); CS_N = -1;
  CS_T = setInterval(async () => {
    if (state.shown !== 'video' || state.vsTab !== 'review') { clearInterval(CS_T); return; }
    const R = await csRuns(), el = document.getElementById('csRun'), html = csRunLine(R); if (!el) return;
    const n = (R.v ? csFound(R.v) : 0) + (R.p ? (R.p.nomatch || 0) + (R.p.found || 0) : 0), typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') || document.querySelector('.vs-fped');
    if (el.csHtml !== html) { const d = document.createElement('div'); d.innerHTML = html; d.firstElementChild.csHtml = html; el.replaceWith(d.firstElementChild); }
    if (!R.v && !R.p && !R.q.length) { VS.ord = null; if (typing) return; clearInterval(CS_T); render(true); return; }   // finished: the order you chose, once; the open page stays open
    if (CS_N >= 0 && n !== CS_N) { if (!document.getElementById('csDetail')) { if (!typing) render(true); } else await csFill(); }   // new pages join at the bottom of the list
    CS_N = n;
  }, 1000);
}

// ---------------------------------------------------------------- the list (picks 2, 5, 9)
// The same headline on different websites, for one client, is one story.
function csStory(x) {
  let t = PP_VIDEO.shown(x.title || ''); const c = t.replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/, ''); if (c.length >= 25) t = c;
  t = t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); return t.length >= 25 && t.split(' ').length >= 4 ? t : '';
}
function csPick(D) {
  const every = D.L.filter(o => (VS.all || o.c.id === VS.cl) && (VS.type === 'all' || (VS.type === 'photo') === !!o.c.photo));
  // Websites and Social media apart, like All copies (Ben, 2026-12-31). A page that was moved takes you along.
  const isS = o => PP_SOCIAL.isSocial(o.x.site), nTab = t => every.filter(o => isS(o) === (t === 'social') && (VS.st === 'new' ? csAsks(o) : o.x.st === VS.st)).length, tabs = { web: nTab('web'), social: nTab('social') };
  if (!VS.soc) VS.soc = !tabs.web && tabs.social ? 'social' : 'web';
  const at0 = VS.sel && every.find(o => o.v === VS.sel); if (at0 && (at0.x.st === VS.st || at0.v === VS.hold)) VS.soc = isS(at0) ? 'social' : 'web';
  const one = every.filter(o => isS(o) === (VS.soc === 'social'));
  const mine = one.filter(o => (o.x.st === VS.st || (VS.st === 'new' && o.v === VS.hold)) && !o.out), late = VS.st === 'new' ? mine.filter(o => o.v !== VS.hold && !PP_VIDEO.inTime(o.x, VS.pub)) : [];
  const inT = mine.filter(o => !late.includes(o)), N = {}; for (const o of inT) N[o.x.kind] = (N[o.x.kind] || 0) + 1;
  if (VS.kind !== 'all' && !N[VS.kind]) VS.kind = 'all';
  const kind = inT.filter(o => VS.kind === 'all' || o.x.kind === VS.kind), aside = o => VS.st === 'new' && VS.kind === 'all' && o.v !== VS.hold && (o.x.kind === 'name' || o.x.kind === 'unread');
  const rank = o => !o.clk ? 1e6 : o.clk.left > 0 ? o.clk.left : 2e6 - o.clk.left, by = VS.st !== 'new' ? (a, b) => (b.x.ansAt || 0) - (a.x.ansAt || 0) : { days: (a, b) => rank(a) - rank(b) || (b.x.pub || b.x.at) - (a.x.pub || a.x.at), pub: (a, b) => (b.x.pub || 0) - (a.x.pub || 0) || b.x.at - a.x.at, at: (a, b) => b.x.at - a.x.at }[VS.sort];
  let main = kind.filter(o => !aside(o)).sort(by);
  // What is on screen keeps its place while you work; new pages come after it.
  const sig = [VS.all ? '' : VS.cl, VS.st, VS.sort, VS.soc].join('|'); if (VS.ord && VS.ord.sig === sig) { const at = new Map(VS.ord.keys.map((k, i) => [k, i])); main.sort((a, b) => (at.get(a.v) ?? 1e9) - (at.get(b.v) ?? 1e9)); }
  const old = VS.ord && VS.ord.sig === sig ? new Set(VS.ord.keys) : null; VS.ord = { sig, keys: [...(old ? VS.ord.keys.filter(k => !main.some(o => o.v === k)) : []), ...main.map(o => o.v)] };
  if (old) VS.ord.keys = [...new Set([...main.map(o => o.v), ...VS.ord.keys])];
  const G = new Map(); if (VS.st === 'new') for (const o of main) { const t = csStory(o.x); if (t) { const k = o.c.id + '|' + t; (G.get(k) || G.set(k, []).get(k)).push(o); } }
  const blocks = [], done = new Set();
  for (const o of main) { if (done.has(o.v)) continue; const t = VS.st === 'new' && csStory(o.x), g = t ? G.get(o.c.id + '|' + t) : null, l = g && new Set(g.map(q => q.x.site)).size > 1 ? g : [o]; l.forEach(q => done.add(q.v)); blocks.push(l); }
  const rest = VS.st === 'new' ? [['name', kind.filter(o => aside(o) && o.x.kind === 'name')], ['unread', kind.filter(o => aside(o) && o.x.kind === 'unread')], ['late', late], ['out', one.filter(o => o.out && o.x.st === 'new' && PP_VIDEO.inTime(o.x, VS.pub))]].filter(([, l]) => l.length) : [];
  const nSt = s => one.filter(o => s === 'new' ? csAsks(o) : o.x.st === s).length;
  const shown = [...blocks.flat(), ...rest.flatMap(([k, l]) => VS.open[k] ? l.slice(0, 200) : [])]; VS.show = shown.map(o => o.v);
  return { one, tabs, blocks, main, rest, N, inT, nSt, shown, sel: shown.find(o => o.v === VS.sel) || shown[0] || null };
}
// The page after this one in the list, or the one before the last.
const csNext = v => { const i = VS.show.indexOf(v); return i < 0 ? '' : VS.show[i + 1] || VS.show[i - 1] || ''; };
function csWhy(x, c, short) {
  const net = PP_VIDEO.NET_NAME[x.net] || '', hit = vsHit(x), pct = hit && hit.pct ? `, ${hit.pct}%` : '';
  if (x.kind === 'embed') return short ? `Their ${net} post is embedded` : `Certain: their own ${net} post is on the page`;
  if (x.kind === 'same') return `Same picture as the client's video${pct}`; if (x.kind === 'maybe') return `Maybe the same picture${pct}`;
  if (x.kind === 'own') return `Own player, credits ${short ? c.name : 'your client'}`;
  if (x.kind === 'credit') return x.un ? `${PP_VIDEO.NET_NAME[x.un]} post embedded, account not shown` : x.link ? `Links to their ${PP_VIDEO.NET_NAME[x.link]}` : `Credits ${c.name}`;
  if (x.kind === 'nophoto') return 'Credit, no photo found';
  if (x.kind === 'name') return x.player ? 'Named, with a player on the page' : 'Named on the page';
  return { blocked: 'The website turned PageProof away', rest: 'The website is being left alone for now', robot: 'The website asked for a robot check', file: 'Not a web page' }[x.fail] || 'The page did not open';
}
const csPicOf = x => { const h = vsHit(x), u = (h && h.img) || x.pic || ''; return /^(https?:|data:image\/)/.test(u) ? u : ''; };
const csImg = (u, alt = '') => u ? `<img src="${esc(u)}" alt="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer">` : '';
function csItem(o, D, sel, caps) {
  const { x, c } = o, many = VS.all, fresh = D.start && x.at > D.start && x.st === 'new';
  const end = x.st === 'stolen' ? (n => n ? `<span class="cs-dl w">${plural(n, 'step')} left</span>` : `<span class="cs-dl">${VS.hold === o.v ? 'Stolen' : 'All done'}</span>`)(csSteps(o, caps).filter(s => !s.ok).length) : x.st === 'new' ? (fresh ? '<span class="cs-dl">Just found</span>' : '') + csLeft(o) : `<span class="vs-m">${esc(vsDay(x.ansAt || x.at))}</span>`;
  return `<button class="cs-li${sel ? ' on' : ''}" data-act="cssel" data-v="${esc(o.v)}" aria-pressed="${!!sel}"><span class="cs-th">${csImg(csPicOf(x))}</span><span class="cs-tx"><b>${esc(PP_VIDEO.shown(x.title) || x.url)}</b><span>${csBy(o)} <span class="vs-m">${many ? esc(c.name) + ' · ' : ''}${x.pub ? 'published ' + esc(vsDay(x.pub)) : 'found ' + esc(vsDay(x.at))}</span></span><span class="vs-m">${vsDot(CS_DOT[x.kind] ?? 'o')}${esc(o.out ? 'Left out: ' + VS_OUT[o.out][0] : x.real ? 'Wrong page, the picture belongs to another story' : csWhy(x, c, 1))}</span></span><span class="cs-end">${end}${x.st === 'new' && o.n && o.out !== 'known' ? `<span class="tag bad" title="${esc(plural(o.n, 'page') + ' on ' + x.site + (o.n === 1 ? ' is' : ' are') + ' marked Stolen or on your Stolen before list')}">${o.n} stolen before</span>` : ''}</span></button>`;
}
const CS_REST = { name: n => [`${plural(n, 'page')} only ${n === 1 ? 'mentions' : 'mention'} the name`, 'often interviews'], unread: n => [`${plural(n, 'page')} would not open`, 'tried again later, up to 3 times'], late: n => [`${plural(n, 'older page')} not shown`, 'published before the time in Filter'], out: () => ['', ''] };
function csListHtml(D, P) {
  const it = o => csItem(o, D, P.sel && P.sel.v === o.v, D.caps); let n = 0;
  const main = P.blocks.map(l => { if (n >= VS.max) return ''; n += l.length; return l.length === 1 ? it(l[0]) : `<section class="card cs-grp" aria-label="Same story"><header><b>Same story on ${plural(new Set(l.map(o => o.x.site)).size, 'site')}</b><span class="sp"></span><button class="btn kbtn" data-act="csgrp" data-v="${esc(l.map(o => o.v).join('\n'))}" aria-haspopup="menu">Answer ${l.length === 2 ? 'both' : 'all ' + l.length}</button></header>${l.map(it).join('')}</section>`; }).join('');
  const rest = P.rest.map(([k, l]) => {
    let [a, b] = CS_REST[k](l.length); if (k === 'out') { const q = {}; for (const o of l) q[o.out] = (q[o.out] || 0) + 1; a = `${l.length} left out by your lists`; b = Object.keys(VS_OUT).filter(z => q[z]).map(z => q[z] + ' ' + VS_OUT[z][q[z] === 1 ? 0 : 1]).join(', '); }
    return `<section class="card cs-rest" data-rest="${k}"><header><b>${a}</b><span class="vs-m">${b}</span><span class="sp"></span><button class="btn kbtn" data-act="csunfold" data-v="${k}" aria-expanded="${!!VS.open[k]}">${VS.open[k] ? 'Hide' : 'Show'}</button></header>${VS.open[k] ? l.slice(0, 200).map(it).join('') : ''}</section>`;
  }).join('');
  return main + (P.main.length > VS.max ? `<button class="btn kbtn" data-act="vsmore">Show ${Math.min(60, P.main.length - VS.max)} more</button>` : '') + rest;
}
const csTabs = P => `<div class="utabs" role="tablist" aria-label="Answered or not">${VS_ST.map(([v, l]) => { const n = P.nSt(v); return `<button role="tab" aria-selected="${v === VS.st}" class="${v === VS.st ? 'on' : ''}" data-act="vsst" data-v="${v}">${l} <span>${n}</span></button>`; }).join('')}</div>`;
// Only the list and its counts: the page on the right, and what you type, stay as they are.
async function csFill() {
  const el = document.getElementById('csList'); if (!el) return;
  const D = await csData(), R = await csRuns(); await csExtra(D, R); const P = csPick(D), t = document.getElementById('csTabs');
  el.innerHTML = csListHtml(D, P); if (t) t.innerHTML = csTabs(P); const w = document.getElementById('csSoc'); if (w) w.innerHTML = csSocTabs(P);
  const n = document.getElementById('csAt'); if (n && P.sel) n.textContent = csAt(P);
}
const csAt = P => `${P.shown.findIndex(o => o.v === P.sel.v) + 1} of ${P.shown.length}`;
async function csExtra(D, R) {
  D.start = R.v || R.p ? Math.min(...[R.v, R.p].filter(Boolean).map(r => r.start)) : 0;
  D.log = (await api.storage.local.get('log')).log || []; D.caps = u => PP_CHECKS.captureOf(D.log, u);
}

// ---------------------------------------------------------------- one page, large (picks 2, 3, 4, 8)
function csMark(q, c) {
  const l = [...(c.names || [c.name]), ...(c.photo ? [] : PP_VIDEO.allHandles(c).map(a => a.h))].filter(w => w && w.length > 2).sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
  return l.length ? PP_VIDEO.shown(q).split(new RegExp('(@?(?:' + l.join('|') + '))', 'giu')).map((t, i) => i % 2 ? `<mark>${esc(t)}</mark>` : esc(t)).join('') : esc(PP_VIDEO.shown(q));
}
// What is left to do for a Stolen page: the same things Stolen asks for in All copies.
function csSteps(o, caps) {
  const { x, c, fp } = o, cap = caps(x.url), v = esc(o.v), bad = x.real || PP_VIDEO.tooOld(x, VS_CLIPS.get(c.id));
  // Not the right page: that comes first, and a capture of the wrong page does not count (Ben, 2026-12-31).
  const right = bad ? [x.real ? { ok: false, t: 'Go to the right story', d: `This page only links to it: <a href="${safeUrl(x.real)}" target="_blank" rel="noreferrer">open the right story${CRI.ext}</a>. Then capture it and make the report.`, b: `<button class="btn kbtn" data-act="vsright" data-v="${v}">Use that story</button>` }
    : { ok: false, t: 'Put in the right page', d: 'This page is older than the video. Then capture the right one and make the report.', b: `<button class="btn kbtn" data-act="vsrp" data-v="${v}">Put in the right page</button>` }] : [];
  const S = [...right, { ok: !!fp, t: 'First publication', d: fp ? esc([PP_VIDEO.NET_NAME[fp.net] || 'Their post', fp.who, fp.at ? new Date(fp.at).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' }) : ''].filter(Boolean).join(', ')) : 'The client\'s own post it was taken from', b: fp ? `<a class="btn kbtn" href="${safeUrl(fp.url)}" target="_blank" rel="noreferrer">${CRI.ext}Open the post</a>` : `<button class="btn kbtn" data-act="vsfp" data-v="${v}">Find it</button>` },
    { ok: !!cap && !bad, t: 'Capture their page', d: cap && bad ? `Your capture from ${esc(vsDay(Date.parse(cap) || cap))} is of the wrong page, so it doesn't count` : cap ? 'Captured ' + esc(vsDay(Date.parse(cap) || cap)) : bad ? 'After the right page is in' : 'Saves the evidence pack while the page is still up', b: bad ? '' : `<button class="btn kbtn" data-act="vscap" data-v="${esc(x.url)}">${cap ? 'Capture again' : 'Capture now'}</button>` }];
  if (!c.photo) S.push({ ok: !!x.rep, t: 'Evidence report', d: x.rep ? 'Made ' + esc(vsDay(x.rep)) + ', in Evidence reports' : bad ? 'After the right page is in' : 'A PDF with both pictures, the first publication and how it was found', b: bad ? '' : `<button class="btn kbtn" data-act="vsreport" data-v="${v}">${x.rep ? 'Make it again' : 'Make the report'}</button>` });
  return S;
}
function csStepsHtml(o, D) {
  const S = csSteps(o, D.caps), left = S.filter(s => !s.ok).length; let blue = true;
  return `<section class="cs-steps" id="csSteps" aria-label="Next steps"><header><h2>Marked Stolen. ${left ? `${['', 'One step', 'Two steps', 'Three steps', 'Four steps'][left]} left` : 'All steps are done'}</h2><span class="sp"></span><button class="btn kbtn" data-act="vsans" data-s="stolen" data-v="${esc(o.v)}">Not stolen after all</button></header>
    ${S.map((s, i) => { const b = !s.ok && blue && s.b ? (blue = false, s.b.replace('btn kbtn', 'btn primary kbtn')) : s.b; return `<div class="cs-step${s.ok ? ' ok' : ''}"><span class="cs-no">${s.ok ? '✓' : i + 1}</span><span><b>${s.t}</b><span class="vs-m">${s.d}</span></span><span class="sp"></span>${b}</div>`; }).join('')}
    <div class="cs-step"><span class="vs-m">You can leave this for later. The Stolen tab shows what is left on each page.</span><span class="sp"></span>${VS.show.length > 1 ? `<button class="btn kbtn" data-act="csstep" data-v="1">Next page ${csKey('↓')}</button>` : ''}</div></section>`;
}
function csFirst(o) {
  const { x, fp, clk } = o, v = esc(o.v); if (x.kind === 'unread' && !fp) return '';
  if (!fp) return `<section class="cs-fp" id="csFirst"><div class="vs-top"><div><h3>First publication</h3><p class="vs-m">Not known yet, so the days left can't be counted.</p></div><span class="sp"></span>${x.up ? `<a class="btn kbtn" href="${safeUrl(x.up)}" target="_blank" rel="noreferrer">${CRI.ext}Open the embedded post</a>` : ''}<button class="btn kbtn" data-act="vsfp" data-v="${v}">Find it</button></div></section>`;
  const d = t => new Date(t).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' }), how = { embed: 'The post embedded on their page.', link: 'Their page links to this post.', picture: 'The video whose picture found this page.', hand: 'Put in by you.' }[fp.how];
  const f = clk ? Math.min(1, Math.max(0, (Date.now() - clk.at) / (clk.end - clk.at))) : 0;
  return `<section class="cs-fp" id="csFirst"><div class="vs-top"><div><h3>First publication</h3><p>Posted ${fp.net ? 'on ' + PP_VIDEO.NET_NAME[fp.net] : ''} ${fp.who ? `by <a href="${safeUrl(fp.url)}" target="_blank" rel="noreferrer">${esc(fp.who)}</a>` : ''} ${fp.at ? 'on ' + d(fp.at) : '<span class="vs-m">date not known</span>'}</p><p class="vs-m">${how}${fp.how === 'hand' ? '' : ' Change it if it was posted somewhere else earlier.'}</p></div><span class="sp"></span><a class="btn kbtn" href="${safeUrl(fp.url)}" target="_blank" rel="noreferrer">${CRI.ext}Open the post</a><button class="btn kbtn" data-act="vsfp" data-v="${v}">Change</button></div>
    ${clk ? `<div class="cs-3m"><span>${esc(vsDay(clk.at))}</span><b>${clk.left > 0 ? plural(clk.left, 'day') + ' left' : '3 months passed'}</b><span>3 months ${clk.left > 0 ? 'is' : 'was'} up ${esc(d(clk.end))}</span></div><span class="vs-bar"><i style="width:${Math.round(f * 100)}%"></i></span>` : ''}</section>`;
}
function csDetail(o, D, P) {
  const { x, c, fp } = o, v = esc(o.v), hit = vsHit(x), old = c.photo ? 0 : PP_VIDEO.tooOld(x, VS_CLIPS.get(c.id)), pic = csPicOf(x), clip = hit && (VS_CLIPS.get(c.id) || []).find(q => q.id === hit.clip), still = clip && clip.stills.find(q => q.s === hit.s), social = PP_SOCIAL.isSocial(x.site);
  const fig = (h, cap) => `<figure>${h || '<span class="cs-none">No picture could be read from this page</span>'}<figcaption>${cap}</figcaption></figure>`;
  const pics = `<div class="cs-pics${hit ? ' two' : ''}">${hit ? fig(still ? csImg(still.th, 'Still of your client\'s video') : '<span class="cs-none">Not kept</span>', hit.s === 'cover' ? 'Client\'s video, cover' : hit.t != null ? 'Client\'s video at ' + PP_CLIPS.clock(hit.t) : 'Client\'s video') : ''}${fig(csImg(pic, 'Picture on their page'), hit ? 'Their page' : pic ? 'Picture on their page' : '')}</div>`;
  const b = (s, l, k) => `<button class="btn cs-ans ${s}${x.st === s ? ' on' : ''}" data-act="vsans" data-s="${s}" data-v="${v}" aria-pressed="${x.st === s}">${l} ${csKey(k)}</button>`;
  return `<section class="card cs-d" id="csDetail" aria-label="The page" data-k="${esc(x.k)}"><div class="cs-bar"><span class="vs-m" id="csAt">${csAt(P)}</span>${o.s.bad ? `<span class="tag bad" title="${esc(o.s.bad.why || '')}">${esc(o.s.bad.label)}</span>` : ''}${x.st === 'new' && o.n && o.out !== 'known' ? `<span class="tag bad">${o.n} stolen before</span>` : ''}${o.out ? `<span class="tag grey">Left out: ${VS_OUT[o.out][0]}</span>` : ''}<span class="sp"></span>
      ${social ? csAcctBtns(o) : `<button class="btn kbtn" data-act="cshide" data-v="${v}" aria-haspopup="menu">Hide this site ▾</button><button class="btn kbtn" data-act="csok" data-v="${v}" aria-haspopup="menu">Approve ▾</button>`}${hit ? `<button class="btn kbtn" data-act="vscmp" data-v="${v}">Compare</button>` : ''}${x.kind === 'nophoto' ? `<button class="btn kbtn" data-act="creditlook" data-v="${esc(x.url)}" data-t="${esc(x.title || '')}" title="Open this page's pictures in Inspect a photo">Look closer</button>` : ''}<a class="btn kbtn" href="${safeUrl(x.url)}" target="_blank" rel="noreferrer">${CRI.ext}Open the page</a><button class="btn kbtn icon" data-act="vsmenu" data-v="${v}" aria-haspopup="menu" aria-label="More for ${esc(x.site)}" title="Capture, report, links">${ic('dots', 18)}</button></div>
    <div class="cs-mid" id="csMid"><div class="cs-top">${pics}<div class="cs-say"><h2>${esc(PP_VIDEO.shown(x.title) || x.url)}</h2><p>${esc(x.site)} <span class="vs-m">${x.pub ? 'published ' + esc(vsDay(x.pub)) : x.kind === 'unread' ? '' : 'no published date on the page'}${VS.all ? ' · ' + esc(c.name) : ''} · found ${esc(vsDay(x.at))}</span></p>${social ? csPoster(o) : ''}
      <div><h3>${vsDot(CS_DOT[x.kind] ?? 'o')}${esc(csWhy(x, c))}</h3><p class="vs-m">${hit ? vsFoundBy(x, hit) : x.kind === 'nophoto' ? `The page names ${esc(c.name)}, but none of their photos were found on it. It may be a licensed use, a photo not in Google Drive, or a picture that could not be read.` : x.kind === 'embed' && x.who ? `Posted by ${x.post ? `<a href="${safeUrl(x.post)}" target="_blank" rel="noreferrer">${esc(x.who)}</a>` : esc(x.who)}` : esc((VS_KIND[x.kind] || ['', ''])[1])}</p></div>
      ${x.quote ? `<q>${csMark(x.quote, c)}</q>` : x.words ? `<p class="vs-m">Found with ${crChip(x.words)}</p>` : ''}${c.photo ? '' : vsWrong(x, c, old)}</div></div>
    ${VS.ac === o.v ? csAcctEdit(o) : ''}${VS.rp === o.v ? vsRpEdit(x, c) : ''}${VS.fp === o.v ? vsFpEdit(x, c, fp) : x.st === 'stolen' && fp ? '' : csFirst(o)}
    ${x.st === 'stolen' ? csStepsHtml(o, D) + '</div>' : `</div><div class="cs-anss" role="group" aria-label="Your answer">${b('stolen', 'Stolen', 'S')}${b('licensed', 'Licensed', 'L')}${b('removed', 'Remove', 'R')}</div>${x.st === 'new' ? '<p class="vs-m">After Licensed or Remove the next page opens by itself. Stolen shows the next steps first.</p>' : `<p class="vs-m">Answered ${esc(vsDay(x.ansAt || x.at))}. Press the same answer again to take it back.</p>`}`}</section>`;
}

// ---------------------------------------------------------------- pick 11: all answered, who next
async function csAllDone(D, R, P) {
  const oth = VS.soc === 'social' ? 'web' : 'social', nOth = P.tabs[oth];
  const S = await PP_WATCH.creditState(), cfg = await PP_WATCH.creditCfg(), done = new Map(); for (const [k, t] of Object.entries(S.done || {})) { const n = k.split('\n')[0]; done.set(n, Math.max(done.get(n) || 0, t)); }
  const l = [...D.C.values()].filter(q => !q.c.photo || q.c.rec).map(({ c }) => ({ c, at: c.photo ? done.get(c.name) || 0 : c.lastTry || 0, n: c.photo ? PP_WATCH.wordsFor(cfg, c.name).length : csCount(c) })).filter(q => q.n).sort((a, b) => a.at - b.at || (a.c.photo ? 1 : 0) - (b.c.photo ? 1 : 0) || a.c.name.localeCompare(b.c.name));
  for (const id of VS.tick) if (!l.some(q => q.c.id === id)) VS.tick.delete(id);
  const T = l.filter(q => VS.tick.has(q.c.id)), qs = T.reduce((a, q) => a + q.n, 0), m = VS.nextMax || 10, busy = R.v || R.p;
  const any = D.L.some(o => o.x.st !== 'new'), wait = [...D.C.values()].reduce((s, q) => s + q.n, 0), one = !VS.all && D.C.get(VS.cl).c;
  return `<section class="card cs-done" id="csDone"><h2>${any ? 'All answered' + (nOth ? VS.soc === 'social' ? ' on Social media' : ' on Websites' : '') + (one ? ' for ' + esc(one.name) : '') : nOth ? 'Nothing to review here' : 'Nothing to review yet'}</h2>${nOth ? `<div class="vs-top cs-wait"><b>${plural(nOth, oth === 'social' ? 'social media post' : 'website')} still ${nOth === 1 ? 'waits' : 'wait'} for an answer.</b><button class="btn kbtn" data-act="cssoc" data-v="${oth}">Show ${nOth === 1 ? 'it' : 'them'}</button></div>` : wait ? `<div class="vs-top cs-wait"><b>${plural(wait, 'page')} of other clients ${wait === 1 ? 'waits' : 'wait'} for an answer.</b><button class="btn kbtn" data-act="cschip" data-v="">Show ${wait === 1 ? 'it' : 'them'}</button></div>` : ''}<p class="vs-m">Tick who to search next. They run one after the other, and results come in here while you work.</p>
    ${l.slice(0, m).map(q => `<label class="cs-cl"><input type="checkbox" data-act="cstick" data-v="${esc(q.c.id)}"${VS.tick.has(q.c.id) ? ' checked' : ''}>${kAv(q.c.name)}<b>${esc(q.c.name)}</b><span class="vs-m">${q.c.photo ? 'Photo client' : 'Video client'}</span><span class="sp"></span><span>${q.at ? 'Searched ' + crAgo(q.at).toLowerCase() : 'Never searched'}</span></label>`).join('')}
    ${l.length > m ? `<button class="btn kbtn" data-act="csnextmore">Show ${Math.min(20, l.length - m)} more</button>` : ''}
    <div class="vs-top cs-go"><span class="vs-m">${qs ? `About ${Math.max(1, Math.round(qs * 50 / 60))} to ${Math.max(2, Math.round(qs * 85 / 60) + 1)} minutes. ` : ''}Google is asked slowly so it doesn't ask for a robot check.</span><span class="sp"></span><button class="btn${T.length ? ' primary' : ''}" data-act="csqueue"${!T.length || busy ? ' disabled' : ''}${busy ? ' title="A search is already running"' : ''}>Search ${T.length ? plural(T.length, 'client') : 'the ticked clients'}</button></div></section>`;
}
const csCount = c => { const off = new Set(c.off || []); return PP_VIDEO.plan(c, '').filter(g => !off.has(g.g)).reduce((a, g) => a + g.qs.length, 0); };
// The ticked clients, one after another. The list is kept, so it carries on if this tab is closed.
function csQueueRun() {
  if (!navigator.locks) return;
  return navigator.locks.request(csWatchId, { ifAvailable: true }, async lock => {
    if (!lock) return;
    for (;;) {
      const R = await csRuns(); if (!R.q.length) return;
      if (R.v || R.p) { await new Promise(q => setTimeout(q, 2000)); continue; }
      const id = R.q[0]; await api.storage.local.set({ csQueue: R.q.slice(1) }); let r = null;
      try { if (id.startsWith('p:')) { const n = id.slice(2); r = await PP_WATCH.creditRun(n, null, { words: PP_WATCH.wordsFor(await PP_WATCH.creditCfg(), n), when: VS.when }); } else r = await PP_VIDEO.start(id, { when: VS.when }); } catch (e) { console.warn('PageProof credit search:', e); }
      if (r && r.why === 'stopped') { await api.storage.local.remove('csQueue'); return; }
    }
  });
}

// ---------------------------------------------------------------- the client card, from the side (pick 10)
async function csCard(D) {
  const q = D.C.get(VS.cl); if (!q) { VS.card = false; return ''; }
  const c = q.c, wrap = h => `<div class="cs-scrim" data-act="cscardx"></div><aside class="cs-card${VS.cardNew ? ' in' : ''}" id="csCard" role="dialog" aria-label="${esc(c.name)}">${h}</aside>`;
  if (c.photo) return wrap(`<div class="cpin">${await crCard(c.rec || { name: c.name }, await PP_WATCH.creditCfg(), await PP_WATCH.creditState(), true)}</div>`);
  const chip = (t, act, v, title = '') => `<span class="vs-chip"${title ? ` title="${esc(title)}"` : ''}>${t}<button data-act="${act}" data-v="${esc(v)}" aria-label="Remove">${CRI.x}</button></span>`;
  const box = (kind, ph) => `<span class="vs-in"><input data-vsadd="${kind}" placeholder="${ph}" aria-label="${ph}" maxlength="200"><button data-act="vsput" data-v="${kind}" aria-label="${ph}">${CRI.plus}</button></span>`;
  const row = (l, chips, sub = '') => `<div class="vs-ln vs-cl"><div class="vs-lab"><b>${l}</b>${sub ? `<span class="vs-m">${sub}</span>` : ''}</div><div class="vs-chips">${chips}</div></div>`;
  const more = VS.find ? PP_VIDEO.moreAccounts(c) : [], PH = { ig: 'Add a handle', tt: 'Add a handle', fb: 'Add a page', yt: 'Link or name', x: 'Add a handle' };
  const P = PP_VIDEO.plan(c, VS.extra), off = new Set(c.off || []), nS = csCount(c), nh = PP_VIDEO.allHandles(c).length, k = await FC.keep(), next = PP_VIDEO.nextAt(c), clips = VS_CLIPS.get(c.id) || [], nw = clips.filter(vsWaits).length;
  return wrap(`<div id="vsCard"><div class="vs-top">${crAvBig(c.name)}<div><h2>${esc(c.name)}</h2><p class="vs-m">Video client. ${plural((c.names || []).length, 'name')} and ${plural(nh, 'handle')}, joined into ${plural(nS, 'search', 'searches')}</p></div><span class="sp"></span><button class="btn kbtn" data-act="cscardx">Close</button></div>
    ${VS.find ? `<div class="vs-find" id="vsFind">${more.length ? `<p>The same handles on networks where this client has none like it. Open one to look. Add it only if it is really theirs.</p>${more.map(a => `<div class="vs-ln"><b>${a.name}</b><span>@${esc(a.h)}</span><span class="sp"></span><a class="btn kbtn" href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">${CRI.ext}Open</a><button class="btn kbtn" data-act="vstake" data-v="${esc(a.net + '|' + a.h)}">Add</button><button class="btn kbtn" data-act="vsnotacc" data-v="${esc(a.net + '|' + a.h)}">Not theirs</button></div>`).join('')}` : '<p>No others to look for. Add a handle first, or they are all on the card already.</p>'}</div>` : ''}
    ${row('Names', (c.names || []).map((n, i) => chip(esc(n), 'vsdel', 'names|' + i)).join('') + box('names', 'Add a name'))}
    ${PP_VIDEO.NETS.map(([n, l]) => row(l, ((c.acc || {})[n] || []).map((a, i) => chip(`<a href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">${a.name ? `<b>${esc(a.name)}</b>${PP_VIDEO.at(a) !== a.name ? ' ' + esc(PP_VIDEO.at(a)) : ''}` : esc(PP_VIDEO.at(a))}</a>${a.wait ? '<span class="vs-m">not checked yet</span>' : ''}`, 'vsdel', n + '|' + i, a.wait ? 'YouTube did not answer when this was added. The daily look checks it.' : '')).join('') + (VS.finding === c.id + '|' + n ? '<span class="vs-chip" role="status">Finding the account…</span>' : box(n, PH[n]))) + (VS.picks || []).filter(p => p.id === c.id && n === 'yt').map(p => vsPick(p, c)).join('')).join('')}
    ${row('Leave out pages with', (c.not || []).map((n, i) => chip(esc(n), 'vsdel', 'not|' + i)).join('') + box('not', 'Add words'), 'names other people share')}
    ${row('Allowed to use it', (c.ok || []).map((n, i) => chip(esc(n), 'vsdel', 'ok|' + i)).join('') + (c.okAcc || []).map((n, i) => chip(`<a href="${safeUrl(n.url)}" target="_blank" rel="noreferrer">${esc(n.handle)}</a>`, 'vsdel', 'okAcc|' + i)).join('') + box('ok', 'Add a site'), 'licensed sites, their own site')}
    <p class="vs-m">Several at once: separate them with commas. Any link to their profile works too. For YouTube, a link to one of their videos also works.</p>
    <div class="vs-ln vs-cl" id="vsRepeat"><div class="vs-lab"><b>Repeat by itself</b><span class="vs-m">beside Keep searching</span></div><div class="vs-chips">${kSeg('How often', 'vsevery', [['off', 'Off'], ['week', 'Weekly'], ['three', 'Every 3 days']], c.every || 'off')}<span class="vs-m">${!next ? '' : 'Next: ' + (!k.on ? 'when Keep searching is on' : next <= Date.now() ? 'next time Keep searching is in its hours' : new Date(next).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }))}</span></div></div>
    <div class="vs-ln vs-cl"><div class="vs-lab"><b>Their videos</b><span class="vs-m">found on their accounts</span></div><div class="vs-chips"><button class="btn kbtn" data-act="csvideos">Open their ${clips.length ? plural(clips.length, 'video') : 'videos'}</button>${nw ? `<span class="vs-m">${nw} new</span>` : ''}</div></div>
    <section id="vsPlan"><h3>What it will search</h3><p class="vs-m">Untick any you don't need. About ${Math.max(1, Math.round(nS * 50 / 60))} to ${Math.max(2, Math.round(nS * 85 / 60) + 1)} minutes on Google. Bing takes about a minute.</p>${P.map(g => `<label class="vs-ln vs-q"><input type="checkbox" data-act="vsoff" data-v="${g.g}" ${off.has(g.g) ? '' : 'checked'}><b>${g.label}</b><span class="mono">${g.qs.map(esc).join('<br>')}</span></label>`).join('')}${nh ? '' : '<p class="vs-m">Add their handles above, so their embedded posts are recognised.</p>'}</section>
    <div class="vs-top vs-end"><button class="btn kbtn" data-act="vsfind" aria-expanded="${!!VS.find}">Look for more accounts</button><button class="btn kbtn" data-act="vsremove" data-v="${esc(c.id)}">Remove this client</button><span class="sp"></span><button class="btn primary" data-act="cssearch">Search this client</button></div></div>`);
}

// ---------------------------------------------------------------- adding a video client: one form (Ben, 2026-12-31)
// What is typed is kept in VS.nw, so a redraw or a wrong link loses nothing. Also opened from the weekly searches page.
const CS_NEW = [['ig', 'Instagram', '@name or a link'], ['tt', 'TikTok', '@name or a link'], ['fb', 'Facebook', 'Page name or a link'], ['yt', 'YouTube', 'Link, @handle or channel name'], ['x', 'X', '@name or a link']];
const csNewForm = () => { const w = VS.nw; if (!w) return '';
  const ln = (k, l, ph, sub = '') => `<div class="cs-nl"><label for="cn-${k}"><b>${l}</b>${sub ? `<span class="vs-m">${sub}</span>` : ''}</label><div><input id="cn-${k}" data-nw="${k}" value="${esc(w[k] || '')}" placeholder="${ph}" maxlength="${k === 'name' ? 80 : 400}" autocomplete="off"><p class="cs-nerr" id="cne-${k}" role="alert" hidden></p></div></div>`;
  const fresh = !w.seen; w.seen = 1;
  return `<div class="cs-scrim" data-act="csnewx"></div><aside class="cs-card cs-new${fresh ? ' in' : ''}" id="csNew" role="dialog" aria-label="Add a video client"><div class="vs-top"><div><h2>Add a video client</h2><p class="vs-m">Only the name is needed. Leave empty what they don't have. You can change all of it later.</p></div><span class="sp"></span><button class="btn kbtn" data-act="csnewx">Close</button></div>
    ${ln('name', 'Name', 'Name sites credit them by')}${ln('names', 'Other names', 'Their company, a nickname', 'if they use any')}
    <h3>Their accounts</h3><p class="vs-m">Type the handle or paste a link to the profile. For more than one, put a comma between them.</p>${CS_NEW.map(([k, l, ph]) => ln(k, l, ph)).join('')}
    <label class="cs-nw"><input type="checkbox" id="cnWeek" ${w.week ? 'checked' : ''}><span><b>Search this client every week by itself</b><span class="vs-m">Runs beside Keep searching. Change it any time under Weekly searches.</span></span></label>
    <div class="vs-top vs-end"><span class="vs-m" id="cnSay" role="status"></span><span class="sp"></span><button class="btn kbtn" data-act="csnewsave">Add client</button><button class="btn primary" data-act="csnewsave" data-v="go">Add and search now</button></div>
    <p class="vs-m">For a photo client, add their photo folder in <a href="#clients">Clients and photos</a>.</p></aside>`;
};
function csNewAfter() {
  const f = document.getElementById('csNew'); if (!f) return;
  for (const i of f.querySelectorAll('[data-nw]')) { i.addEventListener('input', () => { if (VS.nw) VS.nw[i.dataset.nw] = i.value; const e = document.getElementById('cne-' + i.dataset.nw); if (e) e.hidden = true; }); i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ACTS.csnewsave(''); } }); }
  f.querySelector('a[href="#clients"]').addEventListener('click', () => { VS.nw = null; });
  document.getElementById('cnWeek').addEventListener('change', e => { if (VS.nw) VS.nw.week = e.target.checked; });
  if (!f.contains(document.activeElement)) { const n = [...f.querySelectorAll('[data-nw]')].find(i => !i.value) || f.querySelector('[data-nw]'); n.focus({ preventScroll: true }); }
}

// ---------------------------------------------------------------- the page
const csBack = (t, right = '') => `<div class="rvn-ctl kctl"><button class="btn kbtn" data-act="vsback">‹ Back to the results</button><h2 class="cs-h2">${t}</h2><span class="sp"></span>${right}</div>`;
V.video = async () => {
  const a = routeArg('tab'), who = routeArg('client'); state.vsTab = ['videos', 'stats'].includes(a) ? a : 'review';
  const D = await csData(), list = D.videos;
  if (who && D.C.has(who)) { VS.cl = who; VS.all = false; } if (a === 'clients') VS.card = VS.cardNew = true;
  if (state.vsTab === 'review' && (a || who)) history.replaceState(null, '', '#credit');
  const R = await csRuns(); await csExtra(D, R); const live = R.v || R.p;
  if (!D.C.has(VS.cl)) { VS.cl = (live && [...D.C.keys()].find(id => id === (R.v ? R.v.id : 'p:' + R.p.client))) || ([...list].sort((x, y) => (y.lastTry || 0) - (x.lastTry || 0))[0] || {}).id || [...D.C.keys()][0] || ''; VS.all = true; VS.card = false; }
  const wrap = h => head('Copies found', 'Credit search', '') + `<div class="rvn kpn crn vs cs" data-tab="${state.vsTab}">${h}</div>`;
  if (state.vsTab !== 'review' && list.length) { if (VS.cl.startsWith('p:')) VS.cl = list[0].id; return wrap(state.vsTab === 'videos' ? csBack('Their videos') + await vsVideos(list) : csBack('Is it working?', crHalf('video')) + await vsStats(list)); }
  state.vsTab = 'review';
  if (!D.C.size) return wrap(ppEmpty(KI.search, 'Add your first video client', 'Type their name and paste their social media links. PageProof searches Google and Bing for all of them together, opens every page, and shows who embedded, credited or copied their videos.', `<button class="btn primary" data-act="csnew">${CRI.plus}Add a video client</button>`, { id: 'vsEmpty' })) + csNewForm();

  const cur = D.C.get(VS.cl), c = cur.c, P = csPick(D), can = c.photo || csCount(c) > 0;
  const bar = `<section class="card cs-ask" id="vsAsk"><select id="vsClient" data-act="vsclient" aria-label="Client">${await crClientOptions(list, VS.cl)}</select><button class="btn kbtn" data-act="cscard" title="Names, handles, words and repeat">Client card</button><input id="vsExtra" value="${esc(VS.extra)}" placeholder="Extra words for this search only, such as Penn Station" aria-label="Extra words for this search only" maxlength="100"><select id="vsWhen" data-act="vswhen" aria-label="How far back">${Object.entries(PP_VIDEO.WHEN).map(([v, l]) => `<option value="${v}"${VS.when === v ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="btn${P.shown.length || !VS.tick.size ? ' primary' : ''}" id="vsGo" data-act="cssearch"${live || !can ? ' disabled' : ''}${live ? ' title="A search is already running"' : ''}>Search now</button></section>`;
  // chips: who has pages to review, then the ones you searched last
  const lastOf = q => q.c.lastTry || 0, chips = [...D.C.values()].filter(q => q.n || (!q.c.photo && q.c.lastTry) || q.c.id === VS.cl).sort((x, y) => (y.c.id === VS.cl && !y.n ? 0 : y.n) - (x.c.id === VS.cl && !x.n ? 0 : x.n) || lastOf(y) - lastOf(x)).slice(0, 8);
  if (!chips.includes(cur)) chips.push(cur);
  const total = [...D.C.values()].reduce((s, q) => s + q.n, 0), L = c.lastRun, tasks = L ? L.tasks.reduce((s, t) => s + t.n, 0) : 0, dn = L ? L.tasks.reduce((s, t) => s + t.done, 0) : 0;
  const lastS = c.photo ? ((await PP_WATCH.creditState()).log || []).filter(l => l.client === c.name).pop() : null;
  const pr = c.photo && !R.p ? await PP_WATCH.runInfo() : null, prOk = !!(pr && pr.end && pr.client === c.name);
  const say = c.photo ? lastS ? 'Last searched ' + crWhen(lastS.at).replace(/^(Today|Yesterday)/, q => q.toLowerCase()) : 'Not searched yet' : c.lastTry && L ? `Last searched ${crAgo(L.at).toLowerCase()}, ${dn === tasks ? `all ${plural(tasks, 'search', 'searches')} finished` : `${dn} of ${plural(tasks, 'search', 'searches')} finished`}` : 'Not searched yet';
  const chipRow = `<div class="cs-chips" id="csChips"><button class="cs-ch${VS.all ? ' on' : ''}" data-act="cschip" data-v="" aria-pressed="${VS.all}">All clients <i>${total}</i></button>${chips.map(q => { const on = !VS.all && q.c.id === VS.cl; return `<button class="cs-ch${on ? ' on' : ''}" data-act="cschip" data-v="${esc(q.c.id)}" aria-pressed="${on}">${kAv(q.c.name)}${esc(q.c.name)} <i>${q.n}</i></button>`; }).join('')}<button class="cs-ch" data-act="csfind" aria-expanded="${!!VS.pickOn}">Find a client…</button><button class="btn kbtn" id="csAdd" data-act="csnew">${CRI.plus}Add a client</button><span class="sp"></span>${VS.all ? '' : (c.photo ? !prOk : !L) ? `<span class="vs-m">${say}</span>` : `<button class="vs-link cs-last" data-act="csmiss" aria-expanded="${!!VS.miss}" title="Was anything missed?">${say}.${c.every && c.every !== 'off' ? ' Repeats ' + (c.every === 'week' ? 'weekly.' : 'every 3 days.') : ''}</button>`}<a class="btn kbtn" id="csWeekly" href="#credit?tab=clients" title="Choose which clients are searched by themselves">${KI.cal}Weekly searches</a></div>`;
  const find = VS.pickOn ? `<section class="card vs-card" id="csFind"><div class="vs-add"><input id="vsNewClient" placeholder="Type a client's name" aria-label="Find a client" maxlength="80"></div><p class="vs-m" id="csNone" hidden>No client has that name. <button class="vs-link" data-act="csnew" data-v="typed">Add them as a video client</button></p><div class="cs-flist">${[...D.C.values()].sort((x, y) => x.c.name.localeCompare(y.c.name)).map(q => `<button class="cs-ch" data-act="cschip" data-v="${esc(q.c.id)}" data-name="${esc(q.c.name.toLowerCase())}">${kAv(q.c.name)}${esc(q.c.name)} <i>${q.c.photo ? 'photo' : 'video'}</i></button>`).join('')}</div></section>` : '';
  const miss = !VS.all && !c.photo && (VS.miss || (c.pend && !live)) ? vsMissed(c, R.v, Object.fromEntries(D.L.filter(o => o.c.id === c.id && !o.out).map(o => [o.x.k, o.x]))) : !VS.all && VS.miss && prOk ? crRunCard(pr) : '';
  const nF = (VS.pub !== PP_VIDEO.WHEN0) + (VS.kind !== 'all') + (VS.type !== 'all');
  const flt = VS.flt ? `<section class="card cs-flt" id="csFlt" aria-label="Filter"><div><b>Published</b>${kSeg('Published', 'cspub', CS_PUB, VS.pub)}</div><div><b>How sure</b>${kSeg('How sure', 'vskind', [['all', `All <span>${P.inT.length}</span>`], ...CS_KINDS.filter(k => P.N[k]).map(k => [k, `${vsDot(CS_DOT[k] ?? 'o')} ${CS_KIND[k]} <span>${P.N[k]}</span>`])], VS.kind)}</div><div><b>Clients</b>${kSeg('Clients', 'cstype', [['all', 'All'], ['video', 'Video clients'], ['photo', 'Photo clients']], VS.type)}</div>
      <footer>${nF ? '<button class="btn kbtn" data-act="csclear">Clear the filter</button>' : ''}<span class="sp"></span><a href="#video?tab=stats">Is it working?</a></footer></section>` : '';
  const head2 = `<div id="csSoc">${csSocTabs(P)}</div><div class="cs-ctl"><div id="csTabs">${csTabs(P)}</div><span class="sp"></span><button class="btn kbtn" data-act="csflt" aria-expanded="${VS.flt}">Filter${nF ? ' · ' + nF : ''}</button>${VS.st === 'new' ? `<select data-act="cssort" aria-label="Order">${CS_SORT.map(([v, l]) => `<option value="${v}"${VS.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>` : ''}</div>`;
  const photoN = !VS.all && c.photo ? `<p class="vs-m cs-note">Copies that show one of ${esc(c.name)}'s photos go to <a href="#found?via=credit">All copies</a>. Here are the pages that credit them without a photo.</p>` : '';
  VS.sel = P.sel ? P.sel.v : '';
  const listH = csListHtml(D, P), empty = VS.st !== 'new' ? ppEmpty(KI.search, 'Nothing here yet', 'Pages you answer this way are kept here.', '') : live ? ppEmpty(KI.search, 'Searching', 'Pages show here as they are found. You can start answering straight away.', '') : '';
  const body = P.sel ? `<div class="cs-two"><div class="cs-l">${head2}${flt}<div id="csList">${listH}</div>${photoN}</div><div class="cs-r">${csDetail(P.sel, D, P)}</div></div>`
    : `${head2}${flt}${empty || await csAllDone(D, R, P)}<div class="cs-low" id="csList">${listH}</div>${photoN}`;
  if (live || R.q.length) csWatch();
  const card = VS.card ? await csCard(D) : ''; VS.cardNew = false;
  csAcctQueue();
  return wrap(`${bar}${await csWholeBar()}${csRunLine(R)}${chipRow}${find}${miss}${body}`) + (csNewForm() || card);
};
V.video.noAutoRedraw = true;    // answers and typing are never interrupted; the live parts redraw themselves
V.video.after = () => {
  document.body.classList.remove('cpopen');
  csNewAfter();
  if (state.vsTab === 'videos') vsVideosAfter();
  if (state.vsTab === 'review') vsRightCheck();
  const x = document.getElementById('vsExtra');
  if (x) { x.addEventListener('input', () => { VS.extra = x.value; }); x.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); VS.extra = x.value; ACTS.cssearch(); } }); }
  for (const i of document.querySelectorAll('[data-vsadd]')) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ACTS.vsput(i.dataset.vsadd); } });
  crEnter('creditNewW', 'creditaddw');
  for (const [id, act] of [['vsChkUrl', 'vscheck'], ['vsNewClient', ''], ['vsFpUrl', 'vsfpput'], ['vsRpUrl', 'vsrpput']]) { const q = document.getElementById(id); if (q) q.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); if (id === 'vsNewClient') { const one = [...document.querySelectorAll('#csFind .cs-flist [data-name]')].filter(b => !b.hidden); const t = q.value.trim().toLowerCase(), b = one.find(z => z.dataset.name === t) || (one.length === 1 ? one[0] : null); if (b) ACTS.cschip(b.dataset.v); else if (t && !one.length) ACTS.csnew('typed'); return; } ACTS[act](VS.sel); }); }
  const n = document.getElementById('vsNewClient'), fl = document.querySelectorAll('#csFind .cs-flist [data-name]'); if (n && fl.length) { const go = () => { const t = n.value.trim().toLowerCase(); let k = 0; for (const b of fl) { b.hidden = !!(t && !b.dataset.name.includes(t)) || k >= 24; if (!b.hidden) k++; } document.getElementById('csNone').hidden = !t || k > 0; }; n.addEventListener('input', go); go(); }
  // Only the middle of the open page scrolls: its buttons and the answers stay in view (Ben, 2026-12-31).
  const md = document.getElementById('csMid'); if (md) { if (VS.midOf === VS.sel) md.scrollTop = VS.midY || 0; else { VS.midOf = VS.sel; VS.midY = 0; } md.addEventListener('scroll', () => { VS.midY = md.scrollTop; }, { passive: true }); }
  const cd = document.getElementById('csCard'); if (cd) { cd.scrollTop = VS.cardY || 0; cd.addEventListener('scroll', () => { VS.cardY = cd.scrollTop; }, { passive: true }); }
};
const csShow = () => { const e = document.querySelector('.cs-li.on'); if (e) e.scrollIntoView({ block: 'nearest' }); const d = document.getElementById('csDetail'); if (d && d.getBoundingClientRect().top < 0) d.scrollIntoView({ block: 'start' }); };
// After "Capture now" the step ticks itself once the capture is saved.
let CS_CT = null;
function csCapWatch() { clearInterval(CS_CT); const t = Date.now(); let was = null; CS_CT = setInterval(async () => { if (state.shown !== 'video' || Date.now() - t > 6 * 60000) { clearInterval(CS_CT); return; } const l = ((await api.storage.local.get('log')).log || []).length; if (was == null) was = l; else if (l !== was) { clearInterval(CS_CT); if (!document.querySelector('.vs-fped')) render(true); } }, 2000); }
Object.assign(ACTS, {
  vsback: () => { if (state.shown === 'video') vsGo(); else location.hash = '#video'; },
  cssel: async v => { VS.sel = v; if (VS.hold !== v) VS.hold = ''; VS.fp = VS.rp = ''; await render(true); if (innerWidth <= 1200) { const d = document.getElementById('csDetail'); if (d) d.scrollIntoView({ block: 'start' }); } },
  csstep: async d => { const i = VS.show.indexOf(VS.sel), v = VS.show[i + (+d)]; if (!v) return; await ACTS.cssel(v); csShow(); },
  cschip: v => { VS.pickOn = false; VS.miss = false; VS.sel = VS.hold = ''; if (v) { if (v !== VS.cl) { CR.skip = []; CR.solo = false; } VS.cl = v; VS.all = false; } else VS.all = true; VS.max = 60; render(true); },
  csfind: async () => { VS.pickOn = !VS.pickOn; await render(true); const i = document.getElementById('vsNewClient'); if (i) i.focus(); },
  csmiss: () => { VS.miss = !VS.miss; render(true); },
  csflt: () => { VS.flt = !VS.flt; render(true); },
  cspub: v => { VS.pub = v; render(true); },
  cstype: v => { VS.type = v; render(true); },
  csclear: () => { VS.pub = PP_VIDEO.WHEN0; VS.kind = VS.type = 'all'; render(true); },
  cssort: (v, el) => { VS.sort = el.value; VS.ord = null; render(true); },
  csunfold: v => { VS.open[v] = !VS.open[v]; render(true); },
  cscard: () => { VS.card = VS.cardNew = true; VS.cardY = 0; VS.find = false; render(true); },
  csnew: v => { const i = document.getElementById('vsNewClient'); VS.nw = { week: true, name: v === 'typed' && i ? i.value.trim() : '' }; VS.card = VS.pickOn = false; render(true); },
  csnewx: () => { VS.nw = null; render(true); },
  csnewsave: async go => {
    const w = VS.nw; if (!w || w.busy) return;
    const er = (k, t) => { const e = document.getElementById('cne-' + k); if (e) { e.textContent = t; e.hidden = false; } }, say = t => { const e = document.getElementById('cnSay'); if (e) e.textContent = t; };
    const list = k => String(w[k] || '').split(/[,\n;]+/).map(x => x.trim()).filter(Boolean), name = PP_VIDEO.tidy(w.name || '');
    if (!name) { er('name', 'Type their name first.'); document.getElementById('cn-name').focus(); return; }
    if ((await PP_VIDEO.clients()).some(c => c.name.toLowerCase() === name.toLowerCase())) { er('name', name + ' is a video client already.'); return; }
    // Every account is looked up first: the client is added once all of them are right.
    w.busy = 1; let bad = ''; const got = [], picks = [], off = on => { for (const b of document.querySelectorAll('#csNew [data-act="csnewsave"]')) b.disabled = on; };
    off(true); if (CS_NEW.some(([k]) => list(k).length)) say('Checking their accounts…');
    try {
      for (const [k] of CS_NEW) for (const t of list(k)) {
        const r = await PP_VIDEO.find(k, t).catch(() => ({ why: 'That could not be looked up. Try again.' }));
        if (r.a) got.push(r.a); else if (r.pick) picks.push({ q: r.q, list: r.pick }); else { er(k, r.why); bad = bad || k; }
      }
    } finally { w.busy = 0; }
    if (VS.nw !== w) return;                       // closed while it was looking
    off(false); if (bad) { say('Correct what is marked, or clear it.'); const e = document.getElementById('cn-' + bad); if (e) e.focus(); return; }
    const c = await PP_VIDEO.add(name); if (!c) return;
    await PP_VIDEO.edit(c.id, q => { for (const a of got) vsPutAcc(q, a); for (const n of list('names').map(PP_VIDEO.tidy)) if (n && !q.names.some(x => x.toLowerCase() === n.toLowerCase())) q.names.push(n); if (w.week) { q.every = 'week'; q.everyAt = Date.now(); } });
    for (const p of picks) (VS.picks || (VS.picks = [])).push({ id: c.id, k: Date.now().toString(36) + VS.picks.length, ...p });
    VS.nw = null; VS.cl = c.id; VS.all = false; VS.pickOn = false; toast(name + ' is added.');
    // A YouTube name that fits several channels is chosen on the card.
    if (picks.length) { VS.card = VS.cardNew = true; VS.cardY = 0; toast(name + ' is added. Choose their YouTube channel.'); }
    if (state.shown === 'credit') { if (go || picks.length) location.hash = '#credit'; else render(true); } else await render(true);
    if (go) await ACTS.cssearch();
  },
  cscardx: () => { VS.card = false; render(true); },
  csvideos: () => { VS.card = false; vsGo('videos'); },
  cssearch: async () => {
    const R = await csRuns(); if (R.v || R.p) { toast('A search is already running.'); return; }
    VS.card = false; VS.all = false; VS.miss = false; VS.st = 'new'; VS.sel = VS.hold = '';
    if (VS.cl.startsWith('p:')) { CR.cl = VS.cl.slice(2); CR.extra = VS.extra; CR.when = VS.when; await ACTS.creditgo(); } else await ACTS.vssearch();
  },
  csstop: async (v, el) => { el.disabled = true; const R = await csRuns(); await api.storage.local.remove('csQueue'); if (R.v) await PP_VIDEO.stop(); if (R.p) await PP_WATCH.creditStop(); toast('Stopping after the pages in hand. What is left can be carried on later.' + (R.q.length ? ' ' + plural(R.q.length, 'client') + ' after it will not be searched.' : '')); },
  cstick: (v, el) => { if (el.checked) VS.tick.add(v); else VS.tick.delete(v); render(true); },
  csnextmore: () => { VS.nextMax = (VS.nextMax || 10) + 20; render(true); },
  csqueue: async () => { if (!VS.tick.size) return; await api.storage.local.set({ csQueue: [...VS.tick] }); try { PP_STATS.add('credit.queue', VS.tick.size); } catch (e) { /* no stats */ } VS.tick.clear(); VS.all = true; csQueueRun(); setTimeout(() => { if (state.shown === 'video') render(true); }, 900); },
  // One answer for the same story on several websites.
  csgrp: (v, el) => { const n = v.split('\n').length; openRowMenu(el, `<small>Answer ${n === 2 ? 'both' : 'all ' + n}</small>${[['stolen', 'Stolen'], ['licensed', 'Licensed'], ['removed', 'Remove']].map(([s, l]) => `<button data-act="csgrpans" data-s="${s}" data-v="${esc(v)}">${l}</button>`).join('')}`); },
  csgrpans: async (v, el) => {
    closeRowMenu(); const l = v.split('\n'), s = el.dataset.s, undo = [], next = VS.show.find(q => !l.includes(q)) || '';
    for (const id of new Set(l.map(q => q.slice(0, q.indexOf('|'))))) undo.push(await vsAnswer(id, l.filter(q => q.startsWith(id + '|')).map(q => q.slice(id.length + 1)), s));
    VS_BEF = null; try { PP_STATS.add('credit.group'); } catch (e) { /* no stats */ }
    if (l.includes(VS.sel)) VS.sel = next; VS.hold = '';
    toast(`${plural(l.length, 'page')}: ${{ stolen: 'Stolen. Their next steps are on the Stolen tab', licensed: 'Licensed', removed: 'Removed' }[s]}`, async () => { for (const u of undo) await u(); render(true); }); render(true);
  },
});
// S, L, R and the arrows, while no box is being typed in and nothing is open over the page.
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.getElementById('csNew')) { ACTS.csnewx(); return; }
  if (state.shown !== 'video' || state.vsTab !== 'review') return;
  if (e.key === 'Escape' && VS.card && !document.getElementById('rowMenu')) { ACTS.cscardx(); return; }
  if (VS.nw || VS.card || e.ctrlKey || e.metaKey || e.altKey || e.repeat && !/^Arrow/.test(e.key) || document.querySelector('dialog[open],#rowMenu') || (e.target.closest && e.target.closest('input:not([type=checkbox]),textarea,select,[contenteditable]'))) return;
  const s = { s: 'stolen', l: 'licensed', r: 'removed' }[e.key.toLowerCase()];
  if (s) { const b = document.querySelector(`#csDetail .cs-ans[data-s="${s}"]`); if (b) { e.preventDefault(); try { PP_STATS.add('credit.key'); } catch (x) { /* no stats */ } b.click(); } }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (VS.show.length) { e.preventDefault(); ACTS.csstep(e.key === 'ArrowDown' ? 1 : -1); } }
});
addEventListener('hashchange', () => { if (!/^#(credit|video)/.test(location.hash)) { VS.ord = null; VS.hold = ''; VS.card = false; } });
setTimeout(() => { csQueueRun(); }, 8000);
