// Copies found › Credit search, the video clients' half (Ben's picks 1 to 8, 2026-12-30; one page with the
// photo clients' half, pp-credit.js, since the same day). Three tabs: Search now (pick a client,
// see the exact searches, watch it run, what was missed, the repeat), Clients (names and handles per
// network) and Results (sorted by how sure they are). The searching itself is PP_VIDEO in pp-video.js.
const VS_TABS = ['search', 'clients', 'videos', 'results', 'stats'];
const VS = { cl: '', extra: '', when: PP_VIDEO.WHEN0, pub: PP_VIDEO.WHEN0, kind: 'all', st: 'new', name: false, more: {}, n: -1, days: 30, scl: '', check: null };
const VS_KIND = {
  embed: ['Embedded post', 'The page holds the code of your client\'s own post, so this is certain.'],
  same: ['Same picture', 'The page shows a picture of your client\'s video. Your client\'s still is on the left, theirs on the right.'],
  own: ['Their own copy', 'The page credits your client and has its own video player. Check that it plays their video.'],
  credit: ['Credited', 'Your client is named as the source, or their post is linked. Check by eye.'],
  maybe: ['Maybe the same picture', 'Close, but not close enough to be sure. Compare the two pictures.'],
  name: ['Name only', 'Pages that mention your client, often interviews.'],
  unread: ['Would not open', 'Google or Bing listed these for your client, but PageProof could not read them. They are tried again later in a quiet tab, up to 3 times.'],
};
const VS_ST = [['new', 'To answer'], ['stolen', 'Stolen'], ['licensed', 'Licensed'], ['removed', 'Removed']];
// Pages your lists leave out (PP_VIDEO.sift), in words. The same lists All copies uses.
const VS_OUT = { hidden: ['on a hidden site', 'on hidden sites'], ok: ['on an approved site', 'on approved sites'], known: ['on your Stolen before list', 'on your Stolen before list'], country: ['from a country you don\'t show', 'from countries you don\'t show'], adult: ['on an adult or gambling site', 'on adult or gambling sites'], spam: ['on a spam or dead site', 'on spam or dead sites'] };
const vsDay = t => t ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', ...(new Date(t).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }) : '';
const vsGo = (tab, more = '') => { history.replaceState(null, '', '#video' + (tab !== 'search' ? '?tab=' + tab : '') + more); render(true); };
const vsDot = c => `<i class="vs-dot ${c || ''}" aria-hidden="true"></i>`;
const vsLine = (c, text, right = '') => `<div class="vs-ln">${vsDot(c)}<span>${text}</span><span class="sp"></span>${right}</div>`;
const VS_ENG = { bing: ['b', 'B', 'Bing'], google: ['g', 'G', 'Google'] };

// ---------------------------------------------------------------- the running search
function vsRunCard(r) {
  const eng = e => {
    const l = r.tasks.filter(t => t.e === e), done = l.filter(t => t.s === 'done').length, links = l.reduce((a, t) => a + (t.n || 0), 0), rest = l.some(t => t.s === 'rest');
    const s = Math.ceil((r.waitUntil - Date.now()) / 1000);
    const say = !l.length ? 'Not used' : rest && done + l.filter(t => t.s === 'rest' || t.s === 'odd').length === l.length ? 'Asked for a robot check, so it rests'
      : `${done} of ${l.length} done` + (done === l.length ? `, ${plural(links, 'page')}` : e === 'google' && s > 0 ? `, next one in ${s} seconds` : ', searching');
    return [VS_ENG[e], l.length ? done / l.length : 0, say];
  };
  const bar = ([[c, letter, name], f, say]) => `<div><div class="vs-eng"><span class="keng big ${c}">${letter}</span><span class="kn1"><b>${name}</b><span>${say}</span></span></div><div class="vs-bar"><i style="width:${Math.round(f * 100)}%"></i></div></div>`;
  const n = PP_VIDEO.KINDS.reduce((a, k) => a + (r.got[k] || 0), 0);
  return `<section class="card vs-card" id="vsLive" aria-label="Searching now"><div class="vs-top"><div><h2>Searching ${esc(r.client)}</h2><p>${n ? `${plural(n, 'result')} so far. You can start answering straight away.` : 'Results show as they are found.'} Keep this PageProof tab open.</p></div><span class="sp"></span>
    ${n ? '<button class="btn kbtn" data-act="vstab" data-v="results">See the results</button>' : ''}<button class="btn kbtn" data-act="vsstop"${r.stop ? ' disabled' : ''}>${CRI.stop}${r.stop ? 'Stopping…' : 'Stop'}</button></div>
    <div class="vs-three">${bar(eng('bing'))}${bar(eng('google'))}${bar([['', CRI.page, 'Opening the pages'], r.total ? r.read / r.total : 0, `${r.read} of ${r.total} read` + (r.waitUntil > Date.now() ? ' while Google waits' : '')])}</div></section>`;
}
// "Was anything missed?": the run going on now, or the client's last one.
function vsMissed(c, r, items) {
  const live = r && !r.end && r.id === c.id, L = c.lastRun;
  if (!live && !L) return `<section class="card vs-card" id="vsMissed"><h2>Was anything missed?</h2><p>After a search this says which searches finished, and which pages would not open.</p></section>`;
  const tasks = live ? PP_VIDEO.ENGINES.map(e => { const l = r.tasks.filter(t => t.e === e); return { e, n: l.length, done: l.filter(t => t.s === 'done').length, rest: l.filter(t => t.s === 'rest').length, odd: l.filter(t => t.s === 'odd').length }; }).filter(x => x.n) : L.tasks;
  const left = (live ? r.left : L.left) || {}, bad = Object.values(items).filter(x => x.kind === 'unread' && x.st === 'new');
  const rows = tasks.map(t => { const nm = VS_ENG[t.e][2], ok = t.done === t.n;
    return vsLine(ok ? '' : 'w', `${nm}: ${t.done} of ${plural(t.n, 'search', 'searches')} done${t.rest ? '. It asked for a robot check' : t.odd ? '. ' + plural(t.odd, 'page') + ' of results could not be read' : ''}`, ok ? '' : `<span class="vs-m">${live ? 'still going' : 'Not finished'}</span>`); });
  if (!live && c.pend) rows.push(vsLine('w', c.pend.auto ? 'It carries on by itself after the rest, in your hours' : 'Some searches or pages are still to do', '<button class="btn kbtn" data-act="vscarry">Carry on now</button>'));
  if (bad.length) rows.push(vsLine('w', `${plural(bad.length, 'page')} would not open`, `<button class="btn kbtn" data-act="vsopenbad" title="Opens up to 5 in normal tabs">Open them myself</button>`));
  if (!live && (L.more || []).length && !c.pend) rows.push(vsLine('o', `${[...new Set(L.more.map(m => VS_ENG[m.e][2]))].join(' and ')} had more than the first page for ${plural(new Set(L.more.map(m => m.q)).size, 'search', 'searches')}`, '<button class="btn kbtn" data-act="vsnext">Read the next pages</button>'));
  const o = (k, a, b) => { if (left[k]) rows.push(vsLine('o', `${plural(left[k], 'page')} ${left[k] === 1 ? a : b}`)); };
  o('answered', 'you answered before was left out', 'you answered before were left out');
  o('listed', 'was already in the results', 'were already in the results');
  o('seen', 'read before did not name them', 'read before did not name them');
  o('none', 'did not name them once opened', 'did not name them once opened');
  o('words', 'was left out by your "Leave out" words', 'were left out by your "Leave out" words');
  o('ok', 'was on a site allowed to use it', 'were on sites allowed to use it');
  o('hidden', 'was on your Hidden sites list', 'were on your Hidden sites list');
  o('known', 'was on your Stolen before list', 'were on your Stolen before list');
  o('adult', 'was on an adult or gambling site', 'were on adult or gambling sites');
  o('social', 'was on social media', 'were on social media');
  o('gone', 'no longer exists', 'no longer exist');
  return `<section class="card vs-card" id="vsMissed"><h2>Was anything missed?</h2><p>${esc(c.name)}, ${live ? 'now' : crWhen(new Date(L.at).toISOString()).toLowerCase().replace('am', 'AM').replace('pm', 'PM')}${!live && L.why === 'stopped' ? ', stopped by you' : ''}</p>${rows.join('')}
    <p class="vs-foot">This search leaves out posts on Instagram, TikTok, Facebook, YouTube and X. It looks for websites.</p></section>`;
}
let VS_T = null;
function vsWatch(tab) {
  clearInterval(VS_T);
  VS_T = setInterval(async () => {
    if (state.shown !== 'video' || state.vsTab !== tab) { clearInterval(VS_T); return; }
    const r = PP_VIDEO.live() || await PP_VIDEO.runInfo();
    if (!r) return;
    if (r.end) { clearInterval(VS_T); if (tab === 'search') render(true); else vsNewBar(true); return; }
    if (tab === 'results') { vsNewBar(); return; }
    const put = (id, html) => { const el = document.getElementById(id); if (el && el.vsHtml !== html) { const d = document.createElement('div'); d.innerHTML = html; const n = d.firstElementChild; n.vsHtml = html; el.replaceWith(n); } };
    put('vsLive', vsRunCard(r));
    const c = await PP_VIDEO.client(VS.cl); if (c && c.id === r.id) put('vsMissed', vsMissed(c, r, (await PP_VIDEO.results(c.id)).items));
  }, 1000);
}
// Results: rows never move under a click. New ones wait behind a line that says how many.
async function vsNewBar(end) {
  const el = document.getElementById('vsNew'); if (!el) return;
  let n = 0; for (const c of await PP_VIDEO.clients()) n += PP_VIDEO.countKinds(await PP_VIDEO.visible(c, (await PP_VIDEO.results(c.id)).items), VS.pub).all;
  const more = n - VS.n;
  el.hidden = more <= 0;
  if (more > 0) el.innerHTML = `<span>${plural(more, 'more result')} found${end ? '. The search has finished.' : ''}</span><button class="btn kbtn" data-act="vsrefresh">Show ${more === 1 ? 'it' : 'them'}</button>`;
}

// ---------------------------------------------------------------- your lists, from a result
const vsItem = async v => { const i = v.indexOf('|'), c = await PP_VIDEO.client(v.slice(0, i)); return [c, c && (await PP_VIDEO.results(c.id)).items[v.slice(i + 1)]]; };
// A page the way All copies looks at one, so its Hide choices can be used as they are.
const vsAsCopy = x => { const soc = PP_SOCIAL.isSocial(x.site); return { site: x.site, url: x.url, use: soc ? 'social' : 'page', acct: soc ? PP_SOCIAL.fromUrl(x.url) : null }; };
// Hides a site (or one account) everywhere in PageProof. Pages marked Stolen there always stay.
async function vsHide(entry) {
  const e = RS_SITE.tidy(entry) || entry, say = RS_SITE.show(e);
  await RS_LISTS.load(); const wasOk = RS_LISTS.allowed.includes(e), was = RS_LISTS.hidden.includes(e); await RS_LISTS.add('hidden', entry);
  if (!RS_LISTS.hidden.includes(e)) { toast(RS_LISTS.wholeSocial(e) ? 'A whole social site can\'t be hidden, only its accounts.' : 'Could not hide ' + say + '. It will still show.'); return; }
  try { PP_STATS.add('credit.hide'); } catch (x) { /* no stats */ }
  let out = 0, kept = 0;
  for (const c of await PP_VIDEO.clients()) {
    const l = Object.values((await PP_VIDEO.results(c.id)).items).filter(x => FC.hiddenCopy(vsAsCopy(x), [e])), hand = l.filter(x => x.hand && !x.listed).map(x => x.k);
    out += l.filter(x => x.st === 'new').length; kept += l.filter(x => x.st === 'stolen').length;
    if (hand.length) await PP_VIDEO.resChange(c.id, r => { for (const k of hand) if (r.items[k]) r.items[k].listed = 1; });      // one you added yourself follows the lists from now on
  }
  toast(`${say} hidden everywhere in PageProof.${out ? ' ' + plural(out, 'page') + ' left out here.' : ''}${kept ? ' ' + plural(kept, 'page') + ' you marked Stolen there ' + (kept === 1 ? 'stays.' : 'stay.') : ''}`, async () => { await RS_LISTS.load(); if (!was) await RS_LISTS.remove('hidden', e); if (wasOk) await RS_LISTS.add('allowed', e); render(true); });
  render(true);
}
// How many copies and pages you marked Stolen per website, for the "stolen before" tag.
let VS_BEF = null;
async function vsBefore() {
  if (VS_BEF && Date.now() - VS_BEF.at < 60000) return VS_BEF.m;
  const m = new Map(), add = s => { const b = FC.baseOf(s); m.set(b, (m.get(b) || 0) + 1); };
  for (const c of await FC.DB.by('copies', 'status', 'stolen')) if (c.site && c.use !== 'social') add(c.site);
  for (const c of await PP_VIDEO.clients()) for (const x of Object.values((await PP_VIDEO.results(c.id)).items)) if (x.st === 'stolen') add(x.site);
  VS_BEF = { at: Date.now(), m }; return m;
}

// ---------------------------------------------------------------- a result
function vsRow(x, c, many, S) {
  const fp = PP_VIDEO.firstPub(x, VS_CLIPS.get(c.id)), old = PP_VIDEO.tooOld(x, VS_CLIPS.get(c.id)), bad = !!(x.real || old);
  const v = esc(c.id + '|' + x.k), hit = vsHit(x), net = PP_VIDEO.NET_NAME[x.net] || '';
  const sign = x.kind === 'embed' ? [`Embed, ${net}`, x.post ? `<a href="${safeUrl(x.post)}" target="_blank" rel="noreferrer">${esc(x.who || 'their post')}</a>` : esc(x.who || '')]
    : x.kind === 'own' ? ['Own player and a credit', ''] : x.kind === 'credit' ? [x.un ? `${PP_VIDEO.NET_NAME[x.un]} post embedded, account not shown` : x.link ? `Links to their ${PP_VIDEO.NET_NAME[x.link]}` : 'Credit line', '']
    : x.kind === 'same' || x.kind === 'maybe' ? [x.kind === 'same' ? 'Same' + (hit && hit.pct ? ', ' + hit.pct + '%' : '') : 'Maybe' + (hit && hit.pct ? ', ' + hit.pct + '%' : ''), '']
    : x.kind === 'name' ? [x.player ? 'Named, with a player on the page' : 'Named on the page', ''] : [{ blocked: 'The website turned PageProof away', rest: 'The website is being left alone for now', robot: 'The website asked for a robot check', file: 'Not a web page' }[x.fail] || 'The page did not open', ''];
  const b = (s, l) => `<button class="vs-a${x.st === s ? ' on ' + s : ''}" data-act="vsans" data-s="${s}" data-v="${v}" aria-pressed="${x.st === s}">${l}</button>`;
  return `<article class="vs-row${hit ? ' pair' : ''}" data-k="${esc(x.k)}">
    <div class="vs-site"><b>${esc(x.site)}</b><span class="vs-m">${many ? esc(c.name) + ' · ' : ''}found ${esc(vsDay(x.at))}</span>${S && S.out ? `<span class="vs-m">Left out: ${VS_OUT[S.out][0]}</span>` : ''}${S && S.bad ? `<span class="tag bad" title="${esc(S.bad.why || '')}">${esc(S.bad.label)}</span>` : ''}${x.st === 'new' && S && S.n && S.out !== 'known' ? `<span class="tag bad" title="${esc(plural(S.n, 'page') + ' on ' + x.site + (S.n === 1 ? ' is' : ' are') + ' marked Stolen or on your Stolen before list')}">${S.n} stolen before</span>` : ''}</div>
    ${hit ? vsPair(x, c, hit) : `<a class="vs-pic" href="${safeUrl(x.url)}" target="_blank" rel="noreferrer" tabindex="-1" aria-hidden="true">${/^https?:/.test(x.pic || '') ? `<img src="${esc(x.pic)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span>No picture</span>'}</a>`}
    <div class="vs-what"><b>${esc(PP_VIDEO.shown(x.title) || x.url)}</b><a href="${safeUrl(x.url)}" target="_blank" rel="noreferrer">${esc(dec1(x.url))}</a><span class="vs-m vs-when">${x.pub ? 'Published ' + esc(vsDay(x.pub)) : x.kind === 'unread' ? '' : 'No published date on the page'}${vsClock(x, fp)}</span>${vsFirst(x, c, fp)}${vsWrong(x, c, old)}</div>
    <div class="vs-why"><span class="vs-sign">${vsDot({ embed: '', own: '', credit: 'w', same: '', maybe: 'w' }[x.kind] ?? 'o')}<b>${esc(sign[0])}</b> ${sign[1]}</span>${hit ? `<span class="vs-m vs-when">${vsFoundBy(x, hit)}</span>` : ''}${x.quote ? `<q>${esc(PP_VIDEO.shown(x.quote))}</q>` : ''}</div>
    <div class="vs-ans">${b('stolen', 'Stolen')}${b('licensed', 'Licensed')}${b('removed', 'Remove')}${hit ? `<button class="btn kbtn" data-act="vscmp" data-v="${v}">Compare</button>` : ''}${!bad && (x.st === 'stolen' || (hit && x.st === 'new')) ? `<button class="btn kbtn" data-act="vscap" data-v="${esc(x.url)}">Capture their page</button>` : ''}${!bad && x.st === 'stolen' ? `<button class="btn kbtn" data-act="vsreport" data-v="${v}"${x.rep ? ` title="${esc('Made ' + vsDay(x.rep) + '. Press to make it again.')}"` : ''}>${x.rep ? '✓ ' : ''}Evidence report</button>` : ''}<button class="btn sm icon vs-dots" data-act="vsmenu" data-v="${v}" aria-haspopup="menu" aria-label="More for ${esc(x.site)}" title="First publication, hide or approve">${ic('dots', 18)}</button></div>${VS.fp === c.id + '|' + x.k ? vsFpEdit(x, c, fp) : ''}${VS.rp === c.id + '|' + x.k ? vsRpEdit(x, c) : ''}</article>`;
}
// When the client posted the video, read from the post's own number, and when 3 months from then is up
// (Ben, 2026-12-30: work has to be registered in time). Only a date, never advice.
function vsClock(x, fp) {
  if (!fp || !fp.at) return '';
  const d = { ms: fp.at };
  const e = new Date(d.ms), day = e.getDate(); e.setDate(1); e.setMonth(e.getMonth() + 3); e.setDate(Math.min(day, new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate()));
  const left = Math.ceil((e - Date.now()) / 864e5);
  return `<br>Video posted ${esc(vsDay(d.ms))}. 3 months ${left > 0 ? `is up ${esc(vsDay(+e))}, ${plural(left, 'day')} left` : `was up ${esc(vsDay(+e))}`}`;
}
// The client's own post behind the page (PP_VIDEO.firstPub), to open and cross check.
const VS_FP = { embed: 'the post on their page', link: 'linked on their page', picture: 'the video whose picture found this page', hand: 'put in by you' };
function vsFirst(x, c, fp) {
  const v = esc(c.id + '|' + x.k);
  if (x.kind === 'unread' && !fp) return '';
  if (!fp) return `<span class="vs-fp vs-m">First publication not known${x.up ? `. <a href="${safeUrl(x.up)}" target="_blank" rel="noreferrer">Open the embedded post</a>` : ''} <button class="vs-link" data-act="vsfp" data-v="${v}">Find it</button></span>`;
  return `<span class="vs-fp"><b>First publication</b> <a href="${safeUrl(fp.url)}" target="_blank" rel="noreferrer" title="Open the post">${esc([PP_VIDEO.NET_NAME[fp.net] || 'Their post', fp.who].filter(Boolean).join(' '))}${CRI.ext}</a><span class="vs-m">${VS_FP[fp.how]}</span></span>`;
}
// Is this the right page? A picture that is only a link to another story, or a page from before the video.
function vsWrong(x, c, old) {
  const v = esc(c.id + '|' + x.k), link = u => `<a href="${safeUrl(u)}" target="_blank" rel="noreferrer">Open it${CRI.ext}</a>`;
  if (x.real) return `<span class="vs-wrong" role="note"><b>Wrong page.</b> The picture here is only a link to another story on ${esc(x.site)}. ${link(x.real)}<button class="btn kbtn" data-act="vsright" data-v="${v}">Use that story</button></span>`;
  if (old) return `<span class="vs-wrong" role="note"><b>This page is older than the video</b> (${esc(vsDay(old))}), so it is probably not the page that used it. <button class="btn kbtn" data-act="vsrp" data-v="${v}">Put in the right page</button></span>`;
  return x.via ? `<span class="vs-m">Found through <a class="vs-in1" href="${safeUrl(x.via)}" target="_blank" rel="noreferrer">another page</a> that linked here with this picture</span>` : '';
}
const vsRpEdit = (x, c) => `<div class="vs-fped"><b>Put in the right page</b><p class="vs-m">Paste the address of the story that really uses the video. The pictures and your answer move to it.</p>
    <div class="vs-chk"><input id="vsRpUrl" type="url" placeholder="https://" aria-label="Address of the right page" maxlength="2000"><button class="btn primary" data-act="vsrpput" data-v="${esc(c.id + '|' + x.k)}">Save</button><button class="btn kbtn" data-act="vsrp" data-v="${esc(c.id + '|' + x.k)}">Close</button></div></div>`;
async function vsMove(v, url) {
  const [c, x] = await vsItem(v); if (!x) return;
  toast('Reading the right page…');
  const undo = await PP_VIDEO.movePage(c, x.k, url); VS.rp = '';
  if (!undo) { toast('That is the same page.'); return; }
  toast('Moved to the right page.', async () => { await undo(); render(true); }); render(true);
}
// Is a result's page the right one? Read once, when it matters (a report, or a Stolen page on screen).
const vsUnsure = x => x.pics && !x.pg && !x.via && !x.real && !PP_SOCIAL.isSocial(x.site) && !['embed', 'own', 'credit'].includes(x.tk);
let VS_RB = false;
async function vsRightCheck() {
  if (VS_RB) return; VS_RB = true; let hit = 0;
  try { for (const c of await PP_VIDEO.clients()) for (const x of Object.values((await PP_VIDEO.results(c.id)).items).filter(q => q.st === 'stolen' && vsUnsure(q)).slice(0, 5)) { const b = await PP_VIDEO.rightPage(c.id, x.k); if (b.url) hit++; } } catch (e) { console.warn('PageProof right page:', e); }
  VS_RB = false; if (hit && state.shown === 'video' && state.vsTab === 'results' && !VS.fp && !VS.rp) render(true);
}
// The evidence report (Ben, 2026-12-30), the same PDF as in All copies: the client's still beside their
// picture, the first publication, their page and how it was found. Never for a page that is not the right one.
async function vsReport(v) {
  let [c, x] = await vsItem(v); if (!x) return;
  if (vsUnsure(x)) { toast('Checking that this is the right page…'); await PP_VIDEO.rightPage(c.id, x.k).catch(() => 0); [c, x] = await vsItem(v); if (!x) return; }
  const clips = await PP_CLIPS.list(c.id); VS_CLIPS.set(c.id, clips);
  if (x.real || PP_VIDEO.tooOld(x, clips)) { toast(x.real ? 'No report made: the picture on this page is only a link to another story. Use that story first.' : 'No report made: this page is older than the video. Put in the right page first.'); render(true); return; }
  const caseNo = await PP_EVIDENCE.ask(); if (caseNo === null) return;
  toast('Making the evidence report…');
  try {
    const hit = vsHit(x), fp = PP_VIDEO.firstPub(x, clips), post = fp && PP_CLIPS.postOf(fp.url), clip = hit ? clips.find(q => q.id === hit.clip) : post && clips.find(q => q.net === post.net && q.post && q.post === post.post), sh = hit ? hit.s : 'cover';
    const st = clip ? (await PP_CLIPS.pics(clip.id).catch(() => ({})) || {})[sh] : null, blob = st && st.b, wh = sh === 'cover' ? 'cover picture' : hit && hit.t != null ? 'still at ' + PP_CLIPS.clock(hit.t) : 'still';
    const net = PP_VIDEO.NET_NAME[x.net] || '', lens = hit && hit.v === 'same' && x.kind === 'same';
    const [verdict, title, shows] = lens ? ['Same picture', 'Client\'s video picture found on ', 'A picture from the client\'s video'] : x.kind === 'maybe' ? ['Possible use', 'Possible use found on ', 'A picture that looks like the client\'s video']
      : x.kind === 'embed' ? ['Embedded post', 'Client\'s post embedded on ', `The client's own ${net} post is embedded in the page`] : x.kind === 'own' ? ['Credited, with a player', 'Client credited on ', 'The page credits the client and has its own video player']
      : x.kind === 'credit' ? ['Credited', 'Client credited on ', 'The page names the client as the source or links to them'] : x.kind === 'name' ? ['Named on the page', 'Client named on ', 'The page names the client'] : ['Marked by hand', 'Page found on ', 'The page could not be read by PageProof'];
    const engines = [...new Set((x.src || []).map(s => s.split(':')[0]))].filter(e => ['google', 'bing', 'yandex'].includes(e)), soc = PP_SOCIAL.isSocial(x.site);
    const V = { title: title + x.site, verdict, match: !!hit, still: blob ? `Your client's video, ${wh}` : 'Your client\'s video', bits: hit ? [] : [shows],
      first: fp ? [['Post', { t: fp.url, mono: true, max: 3 }], ['Posted by', [fp.who, PP_VIDEO.NET_NAME[fp.net]].filter(Boolean).join(' on ')], fp.at ? ['Posted on', new Date(fp.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })] : ['Posted on', 'Date not known'],
        ['How it is known', { embed: 'This post is embedded in their page', link: 'Their page links to this post', picture: 'A picture from this video found their page', hand: 'Entered by hand' }[fp.how]]] : [['Post', 'Not known']],
      rows: [['What it shows', shows], x.quote ? ['Words on their page', { t: '"' + PP_VIDEO.shown(x.quote) + '"', max: 4 }] : null, x.via ? ['Also seen on', { t: x.via + '  (only a link to the page above)', mono: true, max: 3 }] : null].filter(Boolean) };
    let bm = null; if (blob) { bm = await createImageBitmap(blob); }
    const name = c.name + ' video' + (post && post.post ? ' ' + post.post : '') + (blob ? ' ' + sh : ''), img = (hit && hit.img) || (/^https?:/.test(x.pic || '') ? x.pic : '');
    let owner = null; try { await Promise.race([loadFC(), new Promise((_, r) => setTimeout(() => r(new Error('slow')), 15000))]); owner = await ownerSummary(x.site); } catch (e) { /* the report is fine without it */ }
    const r = await PP_EVIDENCE.make({ blob, name, w: bm && bm.width, h: bm && bm.height, hash: blob ? await RS_UTIL.sha256(blob) : 'video|' + (fp ? fp.url : c.name), client: c.name, path: '', reg: null },
      { url: x.url, site: x.site, title: PP_VIDEO.shown(x.title), img, thumb: img, match: lens ? 'same' : 'maybe', pct: hit && hit.pct ? hit.pct : null, pubMs: soc ? 0 : x.pub || PP_VIDEO.urlDay(x.url), acct: soc ? PP_SOCIAL.fromUrl(x.url) : null, engines, by: 'PageProof Credit search', times: 1 }, { caseNo, collector: await getName(), owner, video: V });
    if (bm) bm.close();
    const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = r.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    await FC.logReport({ id: r.id, file: r.name, url: x.url, site: x.site, photo: name, client: c.name, caseNo });
    await PP_VIDEO.resChange(c.id, q => { if (q.items[x.k]) q.items[x.k].rep = Date.now(); });
    try { PP_STATS.add('video.report'); } catch (e) { /* no stats */ }
    toast('Saved ' + r.name); render(true); return r;
  } catch (e) { console.warn('PageProof report:', e); toast('The report could not be made: ' + (e.message || e)); }
}
// Put in or change it: a link, or one of the client's videos, nearest before the page's date first.
function vsFpEdit(x, c, fp) {
  const v = esc(c.id + '|' + x.k), t = x.pub || x.at, near = q => !q.pub ? 9e15 : q.pub <= t + 864e5 ? t - q.pub : 1e15 + q.pub - t;
  const l = (VS_CLIPS.get(c.id) || []).filter(q => q.url && (!fp || q.url !== fp.url)).sort((a, b) => near(a) - near(b)).slice(0, 6);
  return `<div class="vs-fped"><b>${fp ? 'Change the first publication' : 'Find the first publication'}</b><p class="vs-m">Paste the link to your client's own post.${fp ? ' Do this if they posted the video somewhere else earlier.' : ''}</p>
    <div class="vs-chk"><input id="vsFpUrl" type="url" placeholder="https://" aria-label="Link to your client's post" maxlength="2000"><button class="btn primary" data-act="vsfpput" data-v="${v}">Save</button>${x.fp ? `<button class="btn kbtn" data-act="vsfpdrop" data-v="${v}">Take my link off</button>` : ''}<button class="btn kbtn" data-act="vsfp" data-v="${v}">Close</button></div>
    ${l.length ? `<p class="vs-m">Or pick one of their videos, posted closest before this page first:</p><div class="vs-fpl">${l.map(q => { const s = q.stills && q.stills[0]; return `<div>${s ? `<img src="${esc(s.th)}" alt="">` : '<span class="vs-pic"></span>'}<span><b>${esc(PP_VIDEO.NET_NAME[q.net] || 'Video')}${q.pub ? ', ' + esc(vsDay(q.pub)) : ''}</b><span class="vs-m">${esc(PP_VIDEO.shown(q.title || '').slice(0, 90))}</span><span class="vs-fpb"><a class="btn kbtn" href="${safeUrl(q.url)}" target="_blank" rel="noreferrer">${CRI.ext}Open</a><button class="btn kbtn" data-act="vsfpput" data-v="${v}" data-u="${esc(q.url)}">Use this</button></span></span></div>`; }).join('')}</div>` : ''}
    ${PP_VIDEO.allHandles(c).length ? `<p class="vs-m">Or look on their accounts: ${PP_VIDEO.allHandles(c).slice(0, 12).map(a => `<a href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">${esc((PP_VIDEO.NET_NAME[a.net] || '') + ' ' + PP_VIDEO.at(a))}</a>`).join(', ')}</p>` : ''}</div>`;
}
const vsFpSet = async (v, url) => { const i = v.indexOf('|'), k = v.slice(i + 1); let was; await PP_VIDEO.resChange(v.slice(0, i), r => { const x = r.items[k]; if (!x) return; was = x.fp || ''; if (url) x.fp = url; else delete x.fp; }); return was; };
const dec1 = u => { try { const x = new URL(u); return decodeURIComponent(x.pathname + x.search).slice(0, 120) || '/'; } catch (e) { return String(u).slice(0, 120); } };

// ---------------------------------------------------------------- Is it working? (Ben, 2026-12-30)
const VS_WHY = {
  had: ['', 'PageProof had this page', 'The searches found it.'],
  unread: ['w', 'Listed, but it would not open', 'Google or Bing listed it. The website turned PageProof away.'],
  notlisted: ['w', 'Google and Bing did not list it', 'The page does name the client. More names, a longer time or the next pages of results may bring it.'],
  notnamed: ['w', 'The page does not name the client', 'No name or handle could be read on it, so only a picture search can find it.'],
  misread: ['w', 'PageProof opened it before and left it out', 'That is a mistake in how the page was read. Save stats for Claude and send the file.'],
  words: ['o', 'Left out by your "Leave out" words', 'Take the words off the client\'s card if they are too strict.'],
  ok: ['o', 'On a site allowed to use it', 'Allowed sites are never listed.'],
  hidden: ['o', 'On your Hidden sites list', 'Hidden sites are never listed.'],
  known: ['o', 'On your Stolen before list', 'Those pages are never listed again.'],
  adult: ['o', 'On an adult or gambling site', 'Those sites are never listed.'],
  country: ['o', 'From a country you don\'t show', 'Countries are picked in All copies.'],
  social: ['o', 'On social media', 'This search only looks for websites.'],
};
async function vsStats(list) {
  if (VS.scl && !list.some(c => c.id === VS.scl)) VS.scl = '';
  const O = await PP_VIDEO.numbers(VS.days, VS.scl), n = x => (x || 0).toLocaleString(), pc = (a, b) => b ? Math.round(a / b * 100) + '%' : 'Not yet';
  const cid = VS.scl || VS.cl || list[0].id;
  const tile = (b, l, s) => `<div class="card vs-tile"><b class="num">${b}</b><span>${l}</span><span class="vs-m">${s}</span></div>`;
  const tiles = `<div class="vs-tiles" id="vsTiles">${tile(n(O.found), 'Pages found', `${n(O.by.new)} still to answer`)}${tile(n(O.by.stolen), 'Marked Stolen', `${n(O.by.licensed)} Licensed, ${n(O.by.removed)} removed`)}
    ${tile(pc(O.right, O.answered), 'Were really theirs', O.answered ? `${n(O.right)} of ${n(O.answered)} pages you answered` : 'Shows once you answer pages')}${tile(O.runs.n ? `${n(O.runs.ok)} of ${n(O.runs.n)}` : '0', 'Searches finished', O.runs.ms ? `usually ${plural(Math.max(1, Math.round(O.runs.ms / 60000)), 'minute')}` : 'No finished search yet')}
    ${tile(O.hand.n ? `${n(O.hand.had)} of ${n(O.hand.n)}` : 'Not yet', 'Pages you found that it had too', O.hand.n ? 'from the pages you checked below' : 'Check a few pages below')}${tile(O.lag == null ? 'Not yet' : plural(Math.round(O.lag), 'day'), 'From published to found', 'the usual time')}</div>`;
  const tbl = (id, title, sub, names, data, only) => { const ks = Object.keys(names).filter(k => data[k]); return `<section class="card vs-card" id="${id}"><h2>${title}</h2><p>${sub}</p>${ks.length ? `<div class="vs-scroll"><table class="vs-tbl"><thead><tr><th></th><th>Found</th>${only ? '<th>Only here</th>' : ''}<th>Stolen</th>${only ? '<th>Stolen, only here</th>' : ''}<th>Licensed</th><th>Removed</th></tr></thead><tbody>${ks.map(k => { const o = data[k]; return `<tr><th>${names[k]}</th><td>${n(o.n)}</td>${only ? `<td>${n(o.only)}</td>` : ''}<td>${n(o.stolen)}</td>${only ? `<td>${n(o.onlyStolen)}</td>` : ''}<td>${n(o.licensed)}</td><td>${n(o.removed)}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="vs-foot">Nothing to count yet. It fills in after a search.</p>'}</section>`; };
  const W = VS.check, w = W && VS_WHY[W.why];
  const check = `<section class="card vs-card" id="vsCheck"><h2>Check a page you found yourself</h2><p>Paste a page that uses a client's video. PageProof says if it had it, and if not, why. A few of these a week show what it misses.</p>
    <div class="vs-chk"><select id="vsChkCl" aria-label="Whose video">${list.map(c => `<option value="${esc(c.id)}"${c.id === cid ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select><input id="vsChkUrl" type="url" placeholder="https://" aria-label="Address of the page" maxlength="2000"><button class="btn primary" data-act="vscheck"${VS.checking ? ' disabled' : ''}>${VS.checking ? 'Checking…' : 'Check it'}</button></div>
    ${w ? `<div class="vs-ln" id="vsChkOut" role="status">${vsDot(w[0])}<span><b>${w[1]}</b><br><span class="vs-m">${esc(crHost(W.url))}. ${w[2]}${W.why !== 'had' && W.why !== 'unread' ? ' It is in Results now, to answer.' : ''}</span></span></div>` : ''}
    ${O.hand.n ? `<p class="vs-foot">Checked so far: ${Object.keys(VS_WHY).filter(k => O.hand[k]).map(k => `${VS_WHY[k][1].charAt(0).toLowerCase() + VS_WHY[k][1].slice(1)}: ${O.hand[k]}`).join('; ')}.</p>` : ''}</section>`;
  const help = `<section class="card vs-card" id="vsHelp"><h2>What would help</h2><p>Only what these numbers show. Nothing changes by itself.</p>${O.help.length ? O.help.map(h => `<div class="vs-ln">${vsDot('w')}<span><b>${esc(h[1])}</b><br><span class="vs-m">${esc(h[2])}</span></span></div>`).join('') : `<p class="vs-foot">${O.answered < 10 || O.runs.n < 4 ? `Not enough to go on yet. It needs about 4 searches (${n(O.runs.n)} so far) and 10 answered pages (${n(O.answered)} so far).` : 'Nothing stands out in these numbers.'}</p>`}</section>`;
  const lost = `<section class="card vs-card" id="vsLost"><h2>What got in the way</h2><p>Pages and searches that did not work.</p>
    ${vsLine(O.runs.robot ? 'w' : '', 'Searches where a site asked for a robot check', `<b class="num">${n(O.runs.robot)}</b>`)}${vsLine(O.runs.odd ? 'w' : '', 'Searches with results that could not be read', `<b class="num">${n(O.runs.odd)}</b>`)}
    ${vsLine(O.unread.now ? 'w' : '', 'Pages that would not open', `<b class="num">${n(O.unread.now)}</b>`)}${vsLine('', 'Pages opened on a later try', `<b class="num">${n(O.unread.saved)}</b>`)}${vsLine('o', 'Pages opened that did not name the client', `<b class="num">${n(O.left.none)}</b>`)}
    ${O.sites.length ? `<p class="vs-foot">Websites that would not open most: ${O.sites.map(([s, q]) => esc(s) + ' (' + q + ')').join(', ')}.</p>` : ''}</section>`;
  const terms = `<section class="card vs-card" id="vsTerms"><h2>Which names and handles bring real pages</h2><p>From the pages you answered.</p>${O.terms.length ? O.terms.slice(0, 12).map(t => vsLine(t.no > t.ok ? 'w' : '', esc(t.term), `<span class="vs-m">${n(t.ok)} theirs, ${n(t.no)} removed</span>`)).join('') : '<p class="vs-foot">Shows once you answer pages.</p>'}</section>`;
  const both = await crCompare(VS.days);
  return `<div class="vs-bar1"><select data-act="vsstcl" aria-label="Which client"><option value="">All video clients</option>${list.map(c => `<option value="${esc(c.id)}"${VS.scl === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>${kSeg('How far back', 'vsdays', [['30', '30 days'], ['90', '90 days'], ['365', '1 year']], String(VS.days))}<span class="sp"></span><span class="vs-m">Also in Save stats for Claude, without names or links</span></div>
    ${tiles}${both}<div class="vs-two vs-even"><div class="vs-col">${check}${tbl('vsGroups', 'Which search finds them', 'A search with nothing under "only here" adds nothing the others missed.', PP_VIDEO.GROUP, O.group, 1)}${tbl('vsEngs', 'Google, Bing or Yandex', 'How much each site adds.', { google: 'Google', bing: 'Bing', yandex: 'Yandex' }, O.eng, 1)}${O.clips && O.clips.n ? tbl('vsPicFrom', 'Which pictures find them', `${plural(O.clips.n, 'video')} added, ${n(O.clips.searched)} searched, ${n(O.clips.used)} found on another page.`, PP_CLIPS.FROM, O.clips.by, 1) : ''}${vsShelfStats(O.shelf || {})}${tbl('vsKinds', 'How sure, and what you answered', 'Shows if the order in Results is right.', Object.fromEntries(PP_VIDEO.KINDS.map(k => [k, VS_KIND[k][0]])), O.kind)}</div><div class="vs-col">${help}${lost}${terms}</div></div>`;
}

V.video = async () => {
  const TAB = state.vsTab = VS_TABS.includes(routeArg('tab')) ? routeArg('tab') : 'search';
  const list = (await PP_VIDEO.clients()).slice().sort((a, b) => a.name.localeCompare(b.name));
  const R = {}, S = {}, OUT = {}; let toDo = 0;
  for (const c of list) {
    const items = (await PP_VIDEO.results(c.id)).items; S[c.id] = await PP_VIDEO.sift(c, items); R[c.id] = {}; OUT[c.id] = [];
    for (const [k, x] of Object.entries(items)) { const o = S[c.id].get(k); if (o && o.out) { if (PP_VIDEO.inTime(x, VS.pub)) OUT[c.id].push(x); } else R[c.id][k] = x; }
    toDo += PP_VIDEO.countKinds(R[c.id], VS.pub).all;
  }
  if (routeArg('client') && list.some(c => c.id === routeArg('client'))) VS.cl = routeArg('client');
  if (VS.cl !== '' && !list.some(c => c.id === VS.cl)) VS.cl = '';
  let nNew = 0; for (const c of list) nNew += (await PP_CLIPS.list(c.id)).filter(vsWaits).length;
  const run = PP_VIDEO.live() || await PP_VIDEO.runInfo(), live = !!(run && !run.end && await PP_VIDEO.isLive());
  if (TAB === 'search' && !VS.cl && list.length) VS.cl = live ? run.id : [...list].sort((a, b) => (b.lastTry || 0) - (a.lastTry || 0))[0].id;
  const tabs = [['search', 'Search now'], ['clients', 'Clients', list.length], ['videos', 'Their videos', nNew], ['results', 'Results', toDo], ['stats', 'Is it working?']];
  const ctl = `<div class="rvn-ctl kctl"><div class="utabs" role="tablist" aria-label="Credit search">${tabs.map(([v, l, n]) => `<button role="tab" aria-selected="${v === TAB}" class="${v === TAB ? 'on' : ''}" data-act="vstab" data-v="${v}">${l}${n ? ` <span>${n.toLocaleString()}</span>` : ''}</button>`).join('')}</div><span class="sp"></span>${crHalf('video')}</div>`;
  const addBox = `<div class="vs-add"><input id="vsNewClient" list="vsNames" placeholder="Name of the video client" aria-label="Name of the video client" maxlength="80"><datalist id="vsNames">${(await FC.DB.all('clients')).filter(c => !c.removed).map(c => `<option value="${esc(c.name)}">`).join('')}</datalist><button class="btn kbtn${list.length ? '' : ' primary'}" data-act="vsadd">${CRI.plus}Add a client</button></div>`;
  let body = '';
  if (!list.length) body = ppEmpty(KI.search, 'Add your first video client', 'Then add their names and social media handles. PageProof searches Google and Bing for all of them together, opens every page, and shows who embedded, credited or copied their videos.', addBox, { id: 'vsEmpty' });
  else if (TAB === 'search') {
    const c = list.find(x => x.id === VS.cl), P = PP_VIDEO.plan(c, VS.extra), off = new Set(c.off || []);
    const nS = P.filter(g => !off.has(g.g)).reduce((a, g) => a + g.qs.length, 0), nh = PP_VIDEO.allHandles(c).length;
    const ask = `<section class="card vs-card" id="vsAsk"><h2>Search for any client</h2><p>Pick a client and press Search now. Every name and handle on their card is used.</p>
      <div class="vs-ask"><select id="vsClient" data-act="vsclient" aria-label="Client">${await crClientOptions(list, c.id)}</select>
      <input id="vsExtra" value="${esc(VS.extra)}" placeholder="Extra words for this search only, such as waterspout pier" aria-label="Extra words for this search only" maxlength="100">
      <select id="vsWhen" data-act="vswhen" aria-label="How far back">${Object.entries(PP_VIDEO.WHEN).map(([v, l]) => `<option value="${v}"${VS.when === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn primary" id="vsGo" data-act="vssearch"${live || !nS ? ' disabled' : ''}${live ? ' title="A search is already running"' : ''}>Search now</button></div></section>`;
    const lo = Math.max(1, Math.round(nS * 50 / 60)), hi = Math.max(2, Math.round(nS * 85 / 60) + 1);
    const what = `<section class="card vs-card" id="vsPlan"><div class="vs-top"><div><h2>What it will search</h2><p>${plural((c.names || []).length, 'name')} and ${plural(nh, 'handle')} joined into ${plural(nS, 'search', 'searches')}. Untick any you don't need.</p></div><span class="sp"></span><span class="vs-m">About ${lo} to ${hi} minutes on Google. Bing takes about a minute.</span></div>
      ${P.map(g => `<label class="vs-ln vs-q"><input type="checkbox" data-act="vsoff" data-v="${g.g}" ${off.has(g.g) ? '' : 'checked'}><b>${g.label}</b><span class="mono">${g.qs.map(esc).join('<br>')}</span></label>`).join('')}
      ${nh ? '' : '<p class="vs-foot">Add their Instagram, TikTok, Facebook, YouTube and X handles on the Clients tab, so their embedded posts are recognised.</p>'}</section>`;
    const k = await FC.keep(), next = PP_VIDEO.nextAt(c);
    const repeat = `<section class="card vs-card" id="vsRepeat"><h2>Repeat by itself</h2><p>Searches ${esc(c.name)} again, past 2 months, and adds new pages only.</p>
      <div class="vs-ln"><span>How often</span><span class="sp"></span>${kSeg('How often', 'vsevery', [['off', 'Off'], ['week', 'Weekly'], ['three', 'Every 3 days']], c.every || 'off')}</div>
      <div class="vs-ln"><span>Next search</span><span class="sp"></span><span class="vs-m">${!next ? 'Off' : !k.on ? 'When Keep searching is on' : next <= Date.now() ? 'Next time Keep searching is in its hours' : new Date(next).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</span></div>
      <p class="vs-foot">It runs beside Keep searching, in your hours.</p></section>`;
    const lastN = !live && c.lastRun ? PP_VIDEO.KINDS.reduce((a, q) => a + (c.lastRun.got[q] || 0), 0) : 0;
    const doneCard = !live && c.lastRun ? `<section class="card vs-card vs-top" id="vsDone"><div><h2>${c.pend ? 'Not finished' : 'Last search finished'}</h2><p>${lastN ? plural(lastN, 'new result') + ': ' + PP_VIDEO.KINDS.filter(q => c.lastRun.got[q]).map(q => VS_KIND[q][0].toLowerCase() + ' ' + c.lastRun.got[q]).join(', ') : c.pend ? 'Nothing new so far.' : 'Nothing new on the pages it read.'}</p></div><span class="sp"></span><button class="btn kbtn" data-act="vssee" data-v="${esc(c.id)}">See the results</button></section>` : '';
    body = `<div class="vs-two"><div class="vs-col">${ask}${live ? vsRunCard(run) : doneCard}${what}</div><div class="vs-col">${vsMissed(c, live ? run : null, R[c.id])}${repeat}</div></div>`;
    if (live) vsWatch('search');
  } else if (TAB === 'clients') {
    const c = list.find(x => x.id === VS.cl) || list[0]; VS.cl = c.id;
    const chip = (t, act, v, title = '') => `<span class="vs-chip"${title ? ` title="${esc(title)}"` : ''}>${t}<button data-act="${act}" data-v="${esc(v)}" aria-label="Remove">${CRI.x}</button></span>`;
    const box = (kind, ph) => `<span class="vs-in"><input data-vsadd="${kind}" placeholder="${ph}" aria-label="${ph}" maxlength="200"><button data-act="vsput" data-v="${kind}" aria-label="${ph}">${CRI.plus}</button></span>`;
    const row = (l, chips, sub = '') => `<div class="vs-ln vs-cl"><div class="vs-lab"><b>${l}</b>${sub ? `<span class="vs-m">${sub}</span>` : ''}</div><div class="vs-chips">${chips}</div></div>`;
    const more = VS.find ? PP_VIDEO.moreAccounts(c) : [];
    const PH = { ig: 'Add a handle', tt: 'Add a handle', fb: 'Add a page', yt: 'Link or name', x: 'Add a handle' };
    const card = `<section class="card vs-card" id="vsCard"><div class="vs-top">${crAvBig(c.name)}<div><h2>${esc(c.name)}</h2><p>${plural((c.names || []).length, 'name')} and ${plural(PP_VIDEO.allHandles(c).length, 'handle')} searched together.</p></div><span class="sp"></span>
      <button class="btn kbtn" data-act="vsfind" aria-expanded="${!!VS.find}">Look for more accounts</button><button class="btn primary" data-act="vssee1" data-v="${esc(c.id)}">Search this client</button></div>
      ${VS.find ? `<div class="vs-find" id="vsFind">${more.length ? `<p>The same handles on networks where this client has none like it. Open one to look. Add it only if it is really theirs.</p>${more.map(a => `<div class="vs-ln"><b>${a.name}</b><span>@${esc(a.h)}</span><span class="sp"></span><a class="btn kbtn" href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">${CRI.ext}Open</a><button class="btn kbtn" data-act="vstake" data-v="${esc(a.net + '|' + a.h)}">Add</button><button class="btn kbtn" data-act="vsnotacc" data-v="${esc(a.net + '|' + a.h)}">Not theirs</button></div>`).join('')}` : '<p>No others to look for. Add a handle first, or they are all on the card already.</p>'}</div>` : ''}
      ${row('Names', (c.names || []).map((n, i) => chip(esc(n), 'vsdel', 'names|' + i)).join('') + box('names', 'Add a name'))}
      ${PP_VIDEO.NETS.map(([n, l]) => row(l, ((c.acc || {})[n] || []).map((a, i) => chip(`<a href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">${a.name ? `<b>${esc(a.name)}</b>${PP_VIDEO.at(a) !== a.name ? ' ' + esc(PP_VIDEO.at(a)) : ''}` : esc(PP_VIDEO.at(a))}</a>${a.wait ? '<span class="vs-m">not checked yet</span>' : ''}`, 'vsdel', n + '|' + i, a.wait ? 'YouTube did not answer when this was added. The daily look checks it.' : '')).join('') + (VS.finding === c.id + '|' + n ? '<span class="vs-chip" role="status">Finding the account…</span>' : box(n, PH[n]))) + (VS.picks || []).filter(p => p.id === c.id && n === 'yt').map(p => vsPick(p, c)).join('')).join('')}
      ${row('Leave out pages with', (c.not || []).map((n, i) => chip(esc(n), 'vsdel', 'not|' + i)).join('') + box('not', 'Add words'), 'for names other people share')}
      ${row('Allowed to use it', (c.ok || []).map((n, i) => chip(esc(n), 'vsdel', 'ok|' + i)).join('') + box('ok', 'Add a site'), 'licensed sites and their own site')}
      <div class="vs-top vs-end"><span class="vs-m">Several at once: separate them with commas. Any link to their profile works too. For YouTube, a link to one of their videos also works.</span><span class="sp"></span><button class="btn kbtn" data-act="vsremove" data-v="${esc(c.id)}">Remove this client</button></div></section>`;
    body = `<div class="vs-cls"><section class="card vs-card" id="vsList" aria-label="Video clients">${addBox}${list.map(x => { const n = PP_VIDEO.countKinds(R[x.id], VS.pub).all; return `<button class="vs-pick${x.id === c.id ? ' on' : ''}" data-act="vspick" data-v="${esc(x.id)}">${kAv(x.name)}<span class="kn1"><b>${esc(x.name)}</b><span>${x.lastTry ? 'Searched ' + crAgo(x.lastTry) : 'Not searched yet'}${x.every && x.every !== 'off' ? ' · repeats' : ''}</span></span>${n ? `<span class="vs-m">${n} to answer</span>` : ''}</button>`; }).join('')}</section>${card}</div>`;
  } else if (TAB === 'videos') body = await vsVideos(list);
  else if (TAB === 'stats') body = await vsStats(list);
  else {
    const one = routeArg('client') ? list.filter(c => c.id === routeArg('client')) : list, many = one.length > 1;
    const all = one.flatMap(c => Object.values(R[c.id]).map(x => ({ x, c })));
    VS.n = toDo; await vsClipsOf(one.map(c => c.id));
    const before = await vsBefore(), sOf = o => { const s = S[o.c.id].get(o.x.k), n = ((s && s.n) || 0) + (PP_SOCIAL.isSocial(o.x.site) ? 0 : before.get(FC.baseOf(o.x.site)) || 0); return s || n ? { ...s, n } : null; };
    const outL = VS.st === 'new' ? one.flatMap(c => OUT[c.id].map(x => ({ x, c }))) : [], outN = {}; for (const o of outL) { const k = S[o.c.id].get(o.x.k).out; outN[k] = (outN[k] || 0) + 1; }
    const outBar = outL.length ? `<section class="vs-grp" id="vsOut"><header><h2>Left out by your lists</h2><span class="vs-m">${plural(outL.length, 'page')}: ${Object.keys(VS_OUT).filter(k => outN[k]).map(k => outN[k] + ' ' + VS_OUT[k][outN[k] === 1 ? 0 : 1]).join(', ')}.</span><span class="sp"></span><button class="btn kbtn" data-act="vsout" aria-expanded="${!!VS.out}">${VS.out ? 'Hide' : 'Show'}</button></header>${VS.out ? outL.slice(0, 200).map(o => vsRow(o.x, o.c, many, sOf(o))).join('') : ''}</section>` : '';
    const st0 = all.filter(o => o.x.st === VS.st), st = VS.st === 'new' ? st0.filter(o => PP_VIDEO.inTime(o.x, VS.pub)) : st0, old = st0.length - st.length, N = {}; for (const { x } of st) N[x.kind] = (N[x.kind] || 0) + 1;
    if (VS.kind !== 'all' && !N[VS.kind]) VS.kind = 'all';
    const groups = PP_VIDEO.KINDS.filter(q => N[q] && (VS.kind === 'all' || VS.kind === q)).map(q => {
      const l = st.filter(o => o.x.kind === q).sort((a, b) => (b.x.ansAt || b.x.pub || b.x.at) - (a.x.ansAt || a.x.pub || a.x.at)), fold = q === 'name' && VS.kind === 'all' && VS.st === 'new' && !VS.name, max = VS.more[q] || 60;
      return `<section class="vs-grp" data-kind="${q}"><header><h2>${VS_KIND[q][0]}</h2><span class="vs-m">${plural(l.length, 'page')}. ${VS_KIND[q][1]}</span>${q === 'name' && VS.kind === 'all' && VS.st === 'new' ? `<span class="sp"></span><button class="btn kbtn" data-act="vsname" aria-expanded="${!fold}">${fold ? 'Show' : 'Hide'}</button>` : ''}</header>
        ${fold ? '' : l.slice(0, max).map(o => vsRow(o.x, o.c, many, sOf(o))).join('') + (l.length > max ? `<button class="btn kbtn" data-act="vsmore" data-v="${q}">Show ${Math.min(60, l.length - max)} more</button>` : '')}</section>`; }).join('');
    const nSt = s => all.filter(o => o.x.st === s && (s !== 'new' || PP_VIDEO.inTime(o.x, VS.pub))).length;
    body = `<div class="vs-bar1"><select data-act="vsrescl" aria-label="Which client"><option value="">All video clients</option>${list.map(c => `<option value="${esc(c.id)}"${routeArg('client') === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      ${kSeg('Answered or not', 'vsst', VS_ST.map(([v, l]) => [v, `${l} <span>${nSt(v)}</span>`]), VS.st)}
      ${VS.st === 'new' ? `<select data-act="vspub" aria-label="When the page was published">${[['m2', 'Published in the past 2 months'], ['m3', 'Published in the past 3 months'], ['y', 'Published in the past year'], ['any', 'Published any time']].map(([v, l]) => `<option value="${v}"${VS.pub === v ? ' selected' : ''}>${l}</option>`).join('')}</select>` : ''}<span class="sp"></span>
      ${st.length ? kSeg('How sure', 'vskind', [['all', `All <span>${st.length}</span>`], ...PP_VIDEO.KINDS.filter(q => N[q]).map(q => [q, `${VS_KIND[q][0]} <span>${N[q]}</span>`])], VS.kind) : ''}</div>
      <div class="kbar info vs-new" id="vsNew" role="status" hidden></div>${old ? `<div class="kbar info vs-new" id="vsOld"><span>${plural(old, 'older page')} not shown.</span><button class="btn kbtn" data-act="vspubany">Show all dates</button></div>` : ''}
      ${groups || ppEmpty(KI.search, VS.st === 'new' ? 'Nothing waiting for an answer' : 'Nothing here yet', VS.st === 'new' ? 'New pages show here after a search.' : 'Pages you answer this way are kept here.', VS.st === 'new' ? '<button class="btn kbtn" data-act="vstab" data-v="search">Open Search now</button>' : '')}${outBar}`;
    if (live) vsWatch('results');
  }
  return head('Copies found', 'Credit search', '') + `<div class="rvn kpn crn vs" data-tab="${TAB}">${ctl}${body}</div>`;
};
V.video.noAutoRedraw = true;    // answers and typing are never interrupted; the live parts redraw themselves
V.video.after = () => {
  if (state.vsTab === 'videos') vsVideosAfter();
  if (state.vsTab === 'results') vsRightCheck();
  const x = document.getElementById('vsExtra');
  if (x) { x.addEventListener('input', () => { VS.extra = x.value; }); x.addEventListener('change', () => { if (x.isConnected && !(document.activeElement && document.activeElement.id === 'vsGo')) render(true); }); x.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); VS.extra = x.value; ACTS.vssearch(); } }); }
  for (const i of document.querySelectorAll('[data-vsadd]')) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ACTS.vsput(i.dataset.vsadd); } });
  const q = document.getElementById('vsChkUrl'); if (q) q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ACTS.vscheck(); } });
  const n = document.getElementById('vsNewClient'); if (n) n.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ACTS.vsadd(); } });
};
const vsBegin = async p => {
  let r = null; const done = Promise.resolve(p).then(x => { r = x; return x; });
  await Promise.race([done, new Promise(q => setTimeout(q, 700))]);
  if (state.vsTab !== 'search') vsGo('search'); else render(true);
  done.then(x => { if (!x) toast('That search could not start. Another one may be running in a different PageProof tab.'); if (state.shown === 'video' && state.vsTab === 'search') render(true); }).catch(e => { console.warn('PageProof video search:', e); toast('The search stopped because of an error.'); });
};
// More than one channel could be meant: each with its name, handle and size, to open and choose from.
const vsPick = (p, c) => `<div class="vs-find vs-which" role="group" aria-label="Which channel"><div class="vs-top"><p>Which channel is “${esc(p.q)}”? Open one to check it.</p><span class="sp"></span><button class="btn kbtn" data-act="vsnopick" data-v="${esc(p.k)}">None of these</button></div>${p.list.map((a, i) => `<div class="vs-ln"><span class="kn1"><b>${esc(a.name || a.h)}</b><span class="vs-m">${esc([PP_VIDEO.at(a) !== a.name ? PP_VIDEO.at(a) : '', a.subs].filter(Boolean).join(' · '))}</span></span><span class="sp"></span><a class="btn kbtn" href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">${CRI.ext}Open</a>${(c.acc.yt || []).some(x => x.cid === a.cid) ? '<span class="vs-m">Added</span>' : `<button class="btn kbtn" data-act="vspickyt" data-v="${esc(p.k + '|' + i)}">Add</button>`}</div>`).join('')}</div>`;
// Puts one account on a card, once. The same channel under another link is the same channel.
const vsPutAcc = (c, a) => {
  const l = c.acc[a.net] || (c.acc[a.net] = []), had = l.find(x => (a.cid && x.cid === a.cid) || x.h.toLowerCase() === a.h.toLowerCase() && !(a.cid && x.cid));
  const { net, subs, ...keep } = a;      // eslint-disable-line no-unused-vars
  if (had) { if (a.cid) { Object.assign(had, keep); delete had.wait; } return false; }
  l.push(keep); return true;
};
const vsNames = { ig: 1, tt: 1, fb: 1, yt: 1, x: 1 };
Object.assign(ACTS, {
  vstab: v => { VS.find = false; vsGo(VS_TABS.includes(v) ? v : 'search'); },
  vsclient: () => crPickClient(document.getElementById('vsClient').value),
  vswhen: () => { VS.when = document.getElementById('vsWhen').value; },
  vsoff: async (v, el) => { await PP_VIDEO.edit(VS.cl, c => { c.off = (c.off || []).filter(x => x !== v); if (!el.checked) c.off.push(v); }); render(true); },
  vssearch: async () => {
    if (await PP_VIDEO.isLive()) { toast('A video search is already running.'); return; }
    const c = await PP_VIDEO.client(VS.cl); if (!c) return;
    if (['y', 'any', 'm3'].includes(VS.when)) VS.pub = VS.when;      // a longer search shows its older pages too
    await vsBegin(PP_VIDEO.start(c.id, { extra: VS.extra, when: VS.when }));
  },
  vsstop: async () => { await PP_VIDEO.stop(); toast('Stopping after the pages in hand. What is left can be carried on later.'); },
  vscarry: async () => { if (await PP_VIDEO.isLive()) { toast('A video search is already running.'); return; } await vsBegin(PP_VIDEO.carryOn(VS.cl)); },
  vsnext: async () => { if (await PP_VIDEO.isLive()) { toast('A video search is already running.'); return; } await vsBegin(PP_VIDEO.nextPages(VS.cl)); },
  vsopenbad: async () => { const l = Object.values((await PP_VIDEO.results(VS.cl)).items).filter(x => x.kind === 'unread' && x.st === 'new' && /^https?:/.test(x.url)); for (const x of l.slice(0, 5)) await api.tabs.create({ url: x.url, active: false }); if (l.length > 5) toast('Opened the first 5. All ' + l.length + ' are in Results under Would not open.'); else toast('Opened in new tabs. Answer them in Results under Would not open.'); },
  vsevery: async v => { await PP_VIDEO.edit(VS.cl, c => { c.every = v; c.everyAt = Date.now(); }); toast(v === 'off' ? 'Repeat is off.' : 'This client is searched again by itself.'); render(true); },
  vssee: v => vsGo('results', '&client=' + encodeURIComponent(v)),
  vssee1: v => { VS.cl = v; VS.find = false; vsGo('search'); },
  // ---- clients
  vsadd: async () => { const i = document.getElementById('vsNewClient'); if (!i || !i.value.trim()) { if (i) i.focus(); return; } const c = await PP_VIDEO.add(i.value); if (!c) return; VS.cl = c.id; VS.find = false; vsGo('clients'); },
  vspick: v => { VS.cl = v; VS.find = false; render(true); },
  vsfind: () => { VS.find = !VS.find; render(true); },
  vsput: async kind => {
    const i = document.querySelector(`[data-vsadd="${kind}"]`); if (!i || !i.value.trim()) { if (i) i.focus(); return; }
    const bad = [], id = VS.cl, sites = [], list = i.value.split(/[,\n;]+/).map(x => x.trim()).filter(Boolean);
    if (vsNames[kind]) {
      if (VS.finding) { toast('Still finding the last one.'); return; }
      const say = [], left = [];
      VS.finding = id + '|' + kind; const slow = setTimeout(() => { if (state.shown === 'video') render(true); }, 150);
      try {
        for (const t of list) {
          const r = await PP_VIDEO.find(kind, t).catch(e => { console.warn('PageProof account:', e); return { why: 'That could not be looked up. Try again.' }; });
          if (r.a) {
            let isNew = false; await PP_VIDEO.edit(id, c => { isNew = vsPutAcc(c, r.a); });
            const n = r.a.name || PP_VIDEO.at(r.a);
            if (!isNew) say.push(n + ' is on the card already.');
            else if (r.a.net !== kind) say.push(n + ' is on ' + PP_VIDEO.NET_NAME[r.a.net] + ', so it was added there.');
            else if (r.a.wait) say.push('Added. YouTube did not answer, so it is checked later.');
            else if (r.a.name) say.push('Added ' + r.a.name + '.');
          } else if (r.pick) (VS.picks || (VS.picks = [])).push({ id, k: Date.now().toString(36) + left.length + VS.picks.length, q: r.q, list: r.pick });
          else { say.push(r.why); left.push(t); }
        }
      } finally { clearTimeout(slow); VS.finding = ''; }
      if (say.length) toast(say.join(' '));
      if (state.shown !== 'video') return;
      await render(true);
      const n = document.querySelector(`[data-vsadd="${kind}"]`); if (n && VS.cl === id) { n.value = left.join(', '); n.focus(); }   // what did not work stays, to correct
      return;
    }
    await PP_VIDEO.edit(id, c => {
      for (const t of list) {
        if (kind === 'ok') {
          let s = ''; try { s = FC.baseOf(new URL(/^https?:/i.test(t) ? t : 'https://' + t).hostname.replace(/^www\./, '')); } catch (e) { /* not a site */ }
          if (!/\.[a-z]{2,}$/i.test(s)) { bad.push(t); continue; }
          if (!(c.ok || (c.ok = [])).includes(s)) { c.ok.push(s); sites.push(s); }
        } else { const w = PP_VIDEO.tidy(t), l = c[kind] || (c[kind] = []); if (w && !l.some(x => x.toLowerCase() === w.toLowerCase())) l.push(w); }
      }
    });
    if (bad.length) toast('Not a website: ' + bad.join(', '));
    // Pages of a site that is now allowed leave To answer, like Approve does in All copies.
    if (sites.length) { const ks = Object.values((await PP_VIDEO.results(id)).items).filter(x => x.st === 'new' && sites.includes(FC.baseOf(x.site))).map(x => x.k); if (ks.length) { const undo = await PP_VIDEO.answer(id, ks, 'licensed'); toast(plural(ks.length, 'page') + ' on it marked Licensed.', async () => { await undo(); render(true); }); } }
    await render(true);
    const n = document.querySelector(`[data-vsadd="${kind}"]`); if (n) n.focus();
  },
  vsdel: async v => {
    const [kind, i] = v.split('|'), id = VS.cl; let was = null;
    await PP_VIDEO.edit(id, c => { const l = vsNames[kind] ? c.acc[kind] : c[kind]; was = l.splice(+i, 1)[0]; });
    toast('Taken off.', async () => { await PP_VIDEO.edit(id, c => { (vsNames[kind] ? c.acc[kind] : c[kind]).splice(+i, 0, was); }); render(true); }); render(true);
  },
  vstake: async v => {
    const [n, h] = v.split('|'), id = VS.cl, r = await PP_VIDEO.find(n, '@' + h);
    if (!r.a) { toast(r.why || 'YouTube has no channel with that handle.'); return; }
    await PP_VIDEO.edit(id, c => { vsPutAcc(c, r.a); }); toast('Added to ' + PP_VIDEO.NET_NAME[n] + '.'); render(true);
  },
  vspickyt: async v => {
    const [k, i] = v.split('|'), p = (VS.picks || []).find(x => x.k === k); if (!p) return;
    const a = p.list[+i]; await PP_VIDEO.edit(p.id, c => { vsPutAcc(c, a); });
    VS.picks = VS.picks.filter(x => x.k !== k); toast('Added ' + (a.name || a.h) + '.'); render(true);
  },
  vsnopick: v => { VS.picks = (VS.picks || []).filter(x => x.k !== v); render(true); },
  vsnotacc: async v => { const id = VS.cl; await PP_VIDEO.edit(id, c => { (c.notAcc || (c.notAcc = [])).push(v); }); toast('Not shown again for this client.', async () => { await PP_VIDEO.edit(id, c => { c.notAcc = c.notAcc.filter(x => x !== v); }); render(true); }); render(true); },
  vsremove: async v => { const c = await PP_VIDEO.client(v); if (!c) return; const live = PP_VIDEO.live(); if (await PP_VIDEO.isLive() && (live || await PP_VIDEO.runInfo() || {}).id === v) { toast('Stop its search first.'); return; } const undo = await PP_VIDEO.remove(v); VS.cl = ''; toast(c.name + ' and its results were removed.', async () => { await undo(); VS.cl = v; render(true); }); render(true); },
  // ---- is it working?
  vsstcl: (v, el) => { VS.scl = el.value; render(true); },
  vsdays: v => { VS.days = +v; render(true); },
  vscheck: async () => {
    const i = document.getElementById('vsChkUrl'), id = document.getElementById('vsChkCl').value, u = i.value.trim();
    if (VS.checking) return;
    if (!/^https?:\/\/[^\s.]+\.[^\s]+/i.test(u)) { toast('Paste the whole address, starting with https://'); i.focus(); return; }
    VS.checking = true; VS.cl = id; await render(true);
    try { const r = await PP_VIDEO.checkPage(id, u); VS.check = r && { ...r, url: u }; } catch (e) { console.warn('PageProof video check:', e); toast('That page could not be checked.'); }
    finally { VS.checking = false; if (state.shown === 'video') render(true); }
  },
  // ---- results
  vsrescl: (v, el) => vsGo('results', el.value ? '&client=' + encodeURIComponent(el.value) : ''),
  vspub: (v, el) => { VS.pub = el.value; render(true); },
  vspubany: () => { VS.pub = 'any'; render(true); },
  vsst: v => { VS.st = v; VS.kind = 'all'; render(true); },
  vskind: v => { VS.kind = v; render(true); },
  vsfp: v => { closeRowMenu(); VS.fp = VS.fp === v ? '' : v; render(true); if (VS.fp) setTimeout(() => { const i = document.getElementById('vsFpUrl'); if (i) i.focus(); }, 400); },
  vsreport: async v => { closeRowMenu(); await vsReport(v); },
  vsright: async v => { const [, x] = await vsItem(v); if (x && x.real) await vsMove(v, x.real); },
  vsrp: v => { closeRowMenu(); VS.fp = ''; VS.rp = VS.rp === v ? '' : v; render(true); if (VS.rp) setTimeout(() => { const i = document.getElementById('vsRpUrl'); if (i) i.focus(); }, 400); },
  vsrpput: async v => { const i = document.getElementById('vsRpUrl'), t = i ? i.value.trim() : ''; let u = null; try { u = new URL(/^https?:/i.test(t) ? t : 'https://' + t); } catch (e) { /* said below */ } if (!t || !u || !/\./.test(u.hostname)) { toast('Paste the address of the right page first.'); if (i) i.focus(); return; } await vsMove(v, u.href); },
  vsfpput: async (v, el) => {
    const i = document.getElementById('vsFpUrl'), t = (el && el.dataset.u) || (i ? i.value.trim() : '');
    let u; try { u = new URL(/^https?:/i.test(t) ? t : 'https://' + t); } catch (e) { u = null; }
    if (!t || !u || !/\./.test(u.hostname)) { toast('Paste the link to the post first.'); if (i) i.focus(); return; }
    const p = PP_CLIPS.postOf(u.href), was = await vsFpSet(v, (p && p.url) || u.href); VS.fp = '';
    try { PP_STATS.add('video.firstpub'); } catch (e) { /* no stats */ }
    toast('First publication saved.', async () => { await vsFpSet(v, was); render(true); }); render(true);
  },
  vsfpdrop: async v => { const was = await vsFpSet(v, ''); VS.fp = ''; toast('Your link is off.', async () => { await vsFpSet(v, was); render(true); }); render(true); },
  vsout: () => { VS.out = !VS.out; render(true); },
  // The ⋯ menu: hide or approve the website, the same choices and the same lists as in All copies.
  vsmenu: async (v, el) => {
    const [c, x] = await vsItem(v); if (!x) return;
    const fp = PP_VIDEO.firstPub(x, VS_CLIPS.get(c.id)), y = vsAsCopy(x), who = y.acct ? y.acct.handle : FC.baseOf(x.site), a = esc(v), hid = (await PP_VIDEO.sift(c, { [x.k]: { ...x, st: 'new', hand: 0 } })).get(x.k), h = hid && hid.out === 'hidden' ? RS_SITE.entryFor(x.site, x.url, RS_LISTS.hidden) : '';
    openRowMenu(el, `${PP_SOCIAL.isSocial(x.site) && !y.acct ? '' : `<small>Approve ${esc(who)}</small><button data-act="vsokay" data-v="one|${a}">${ic('check', 16)}<span>For ${esc(c.name)} only</span></button><button data-act="vsokay" data-v="all|${a}">${ic('check', 16)}<span>For every client</span></button>`}
      ${h ? `<small>Hidden site</small><button data-act="vsunhide" data-v="${esc(h)}">${ic('undo', 16)}<span>Show ${esc(RS_SITE.show(h))} again</span></button>` : hideChoices(y).length ? `<small>${y.use === 'social' ? 'Hide' : 'Hide this site'}</small>${hideChoices(y).map(([e, l, d, warn]) => `<button data-act="vshide" data-v="${esc(e)}"${warn ? ` title="${esc(d)}" style="color:var(--bad)"` : ''}>${ic('ban', 16)}<span>${esc(l)}</span></button>`).join('')}` : ''}
      <hr><button data-act="vsreport" data-v="${a}">${ic('doc', 16)}<span>Evidence report</span></button>${x.pics ? `<button data-act="vsrp" data-v="${a}">${ic('edit', 16)}<span>Put in the right page</span></button>` : ''}<button data-act="vsfp" data-v="${a}">${ic('edit', 16)}<span>${fp ? 'Change' : 'Find'} the first publication</span></button>${fp ? `<button data-act="copytext" data-v="${esc(fp.url)}">${ic('link', 16)}<span>Copy the first publication link</span></button>` : ''}<button data-act="vscap" data-v="${esc(x.url)}">${ic('cam', 16)}<span>Capture their page</span></button><button data-act="copytext" data-v="${esc(x.url)}">${ic('link', 16)}<span>Copy their page's link</span></button>`);
  },
  vshide: async e => { closeRowMenu(); await vsHide(e); },
  vsunhide: async e => { closeRowMenu(); await RS_LISTS.load(); await RS_LISTS.remove('hidden', e); toast(RS_SITE.show(e) + ' shows again.', async () => { await RS_LISTS.load(); await RS_LISTS.add('hidden', e); render(true); }); render(true); },
  vsokay: async v => {
    closeRowMenu();
    const all = v.startsWith('all|'), [c, x] = await vsItem(v.slice(4)); if (!x) return;
    const y = vsAsCopy(x), base = FC.baseOf(x.site), same = z => y.acct ? (vsAsCopy(z).acct || {}).key === y.acct.key : !PP_SOCIAL.isSocial(z.site) && FC.baseOf(z.site) === base, undo = [], ph = await FC.DB.get('clients', c.name).catch(() => null);
    if (y.acct) { if (!all && !ph) { toast('Only a client with photos can have its own approved accounts. Pick For every client.'); return; } undo.push(await FC.approveAccount(y.acct, all ? '' : c.name)); }
    else {
      if (all || ph) undo.push(await FC.approveSite(base, all ? '' : c.name));
      if (!all && !(c.ok || []).includes(base)) { await PP_VIDEO.edit(c.id, q => { (q.ok || (q.ok = [])).push(base); }); undo.push(() => PP_VIDEO.edit(c.id, q => { q.ok = (q.ok || []).filter(s => s !== base); })); }
    }
    let n = 0; for (const q of all ? await PP_VIDEO.clients() : [c]) { const ks = Object.values((await PP_VIDEO.results(q.id)).items).filter(z => same(z) && (z.st === 'new' || (q.id === c.id && z.k === x.k))).map(z => z.k); if (ks.length) { n += ks.length; undo.push(await PP_VIDEO.answer(q.id, ks, 'licensed')); } }
    try { PP_STATS.add('credit.approve'); } catch (e) { /* no stats */ }
    toast(`${y.acct ? y.acct.handle : base} is approved for ${all ? 'every client' : c.name}. ${plural(n, 'page')} marked Licensed.`, async () => { for (const u of undo.reverse()) if (u) await u(); render(true); }); render(true);
  },
  vsname: () => { VS.name = !VS.name; render(true); },
  vsmore: v => { VS.more[v] = (VS.more[v] || 60) + 60; render(true); },
  vsrefresh: () => render(true),
  vscap: async v => { await api.runtime.sendMessage({ type: 'captureUrl', url: v, src: 'stolen' }).catch(() => {}); toast('Opening the page to capture it…'); },
  vsans: async (v, el) => {
    const i = v.indexOf('|'), id = v.slice(0, i), k = v.slice(i + 1), x = (await PP_VIDEO.results(id)).items[k]; if (!x) return;
    const s = x.st === el.dataset.s ? 'new' : el.dataset.s, undo = await PP_VIDEO.answer(id, k, s); VS_BEF = null;
    const say = { stolen: 'Stolen', licensed: 'Licensed', removed: 'Removed', new: 'Back in To answer' }[s];
    toast(`${x.site}: ${say}`, async () => { await undo(); render(true); });
    render(true);
  },
});
