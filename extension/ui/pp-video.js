// Copies found › Credit search: what the page (ui/pp-creditpage.js) needs for a result and for a video client
// (Ben's picks 1 to 8, 2026-12-30): first publication, the right page, the evidence report, your lists,
// names and handles, and "Is it working?". The searching itself is PP_VIDEO in pp-video.js.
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
const VS_ST = [['new', 'To review'], ['stolen', 'Stolen'], ['licensed', 'Licensed'], ['removed', 'Removed']];
// Pages your lists leave out (PP_VIDEO.sift), in words. The same lists All copies uses.
const VS_OUT = { hidden: ['on a hidden site', 'on hidden sites'], ok: ['on an approved site', 'on approved sites'], known: ['on your Stolen before list', 'on your Stolen before list'], country: ['from a country you don\'t show', 'from countries you don\'t show'], own: ['on the client\'s own account', 'on the client\'s own accounts'], repost: ['a repost or share', 'reposts and shares'], list: ['a search page, not one post', 'search pages, not one post'], adult: ['on an adult or gambling site', 'on adult or gambling sites'], spam: ['on a spam or dead site', 'on spam or dead sites'] };
const vsDay = t => t ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', ...(new Date(t).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }) : '';
const vsGo = (tab = '', more = '') => { history.replaceState(null, '', '#video' + (tab ? '?tab=' + tab : '') + more); render(true); };
const vsDot = c => `<i class="vs-dot ${c || ''}" aria-hidden="true"></i>`;
const vsLine = (c, text, right = '') => `<div class="vs-ln">${vsDot(c)}<span>${text}</span><span class="sp"></span>${right}</div>`;
const VS_ENG = { bing: ['b', 'B', 'Bing'], google: ['g', 'G', 'Google'] };

// ---------------------------------------------------------------- what was missed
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
// ---------------------------------------------------------------- your lists, from a result
const vsItem = async v => {
  const i = v.indexOf('|'), id = v.slice(0, i), k = v.slice(i + 1);
  if (id.startsWith('p:')) return [{ id, name: id.slice(2), photo: 1 }, (await PP_WATCH.noPhoto()).find(x => x.client === id.slice(2) && x.k === k)];
  const c = await PP_VIDEO.client(id); return [c, c && (await PP_VIDEO.results(c.id)).items[k]];
};
// Answers one or more pages of one client. Gives back an undo.
const vsAnswer = async (id, ks, st) => { if (!id.startsWith('p:')) return PP_VIDEO.answer(id, ks, st); const u = []; for (const k of [].concat(ks)) u.push(await PP_WATCH.noPhotoAnswer(id.slice(2), k, st)); return async () => { for (const f of u) await f(); }; };
// A page the way All copies looks at one, so its Hide choices can be used as they are.
const vsAsCopy = x => { const soc = PP_SOCIAL.isSocial(x.site); return { site: x.site, url: x.url, use: soc ? 'social' : 'page', acct: PP_VIDEO.acctOf(x) }; };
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
  const undo = await PP_VIDEO.movePage(c, x.k, url); VS.rp = ''; if (undo) VS.sel = c.id + '|' + PP_VIDEO.linkKey(url);
  if (!undo) { toast('That is the same page.'); return; }
  toast('Moved to the right page.', async () => { await undo(); render(true); }); render(true);
}
// Is a result's page the right one? Read once, when it matters (a report, or a Stolen page on screen).
const vsUnsure = x => x.pics && !x.pg && !x.via && !x.real && !PP_SOCIAL.isSocial(x.site) && !['embed', 'own', 'credit'].includes(x.tk);
let VS_RB = false;
async function vsRightCheck() {
  if (VS_RB) return; VS_RB = true; let hit = 0;
  try { for (const c of await PP_VIDEO.clients()) for (const x of Object.values((await PP_VIDEO.results(c.id)).items).filter(q => q.st === 'stolen' && vsUnsure(q)).slice(0, 5)) { const b = await PP_VIDEO.rightPage(c.id, x.k); if (b.url) hit++; } } catch (e) { console.warn('PageProof right page:', e); }
  VS_RB = false; if (hit && state.shown === 'video' && state.vsTab === 'review' && !VS.fp && !VS.rp) render(true);
}
// The evidence report (Ben, 2026-12-30), the same PDF as in All copies: the client's still beside their
// picture, the first publication, their page and how it was found. Never for a page that is not the right one.
async function vsReport(v) {
  let [c, x] = await vsItem(v); if (!x || c.photo) return;
  if (vsUnsure(x)) { toast('Checking that this is the right page…'); await PP_VIDEO.rightPage(c.id, x.k).catch(() => 0); [c, x] = await vsItem(v); if (!x) return; }
  const clips = await PP_CLIPS.list(c.id); VS_CLIPS.set(c.id, clips);
  if (x.real || PP_VIDEO.tooOld(x, clips)) { toast(x.real ? 'This is the wrong page, so no report was made. Press Use that story, then make the report.' : 'No report made: this page is older than the video. Put in the right page first.'); await render(true); const q = document.getElementById('csSteps') || document.querySelector('.vs-wrong'); if (q) q.scrollIntoView({ block: 'center' }); return; }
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
      { url: x.url, site: x.site, title: PP_VIDEO.shown(x.title), img, thumb: img, match: lens ? 'same' : 'maybe', pct: hit && hit.pct ? hit.pct : null, pubMs: soc ? 0 : x.pub || PP_VIDEO.urlDay(x.url), acct: PP_VIDEO.acctOf(x), engines, by: 'PageProof Credit search', times: 1 }, { caseNo, collector: await getName(), owner, video: V });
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
    ${!c.photo && PP_VIDEO.allHandles(c).length ? `<p class="vs-m">Or look on their accounts: ${PP_VIDEO.allHandles(c).slice(0, 12).map(a => `<a href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">${esc((PP_VIDEO.NET_NAME[a.net] || '') + ' ' + PP_VIDEO.at(a))}</a>`).join(', ')}</p>` : ''}</div>`;
}
const vsFpSet = async (v, url) => { const i = v.indexOf('|'), id = v.slice(0, i), k = v.slice(i + 1); let was; const put = x => { if (!x) return; was = x.fp || ''; if (url) x.fp = url; else delete x.fp; }; if (id.startsWith('p:')) await PP_WATCH.noPhotoChange(id.slice(2), k, put); else await PP_VIDEO.resChange(id, r => put(r.items[k])); return was; };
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
    ${w ? `<div class="vs-ln" id="vsChkOut" role="status">${vsDot(w[0])}<span><b>${w[1]}</b><br><span class="vs-m">${esc(crHost(W.url))}. ${w[2]}${W.why !== 'had' && W.why !== 'unread' ? ' It is in To review now.' : ''}</span></span></div>` : ''}
    ${O.hand.n ? `<p class="vs-foot">Checked so far: ${Object.keys(VS_WHY).filter(k => O.hand[k]).map(k => `${VS_WHY[k][1].charAt(0).toLowerCase() + VS_WHY[k][1].slice(1)}: ${O.hand[k]}`).join('; ')}.</p>` : ''}</section>`;
  const help = `<section class="card vs-card" id="vsHelp"><h2>What would help</h2><p>Only what these numbers show. Nothing changes by itself.</p>${O.help.length ? O.help.map(h => `<div class="vs-ln">${vsDot('w')}<span><b>${esc(h[1])}</b><br><span class="vs-m">${esc(h[2])}</span></span></div>`).join('') : `<p class="vs-foot">${O.answered < 10 || O.runs.n < 4 ? `Not enough to go on yet. It needs about 4 searches (${n(O.runs.n)} so far) and 10 answered pages (${n(O.answered)} so far).` : 'Nothing stands out in these numbers.'}</p>`}</section>`;
  const lost = `<section class="card vs-card" id="vsLost"><h2>What got in the way</h2><p>Pages and searches that did not work.</p>
    ${vsLine(O.runs.robot ? 'w' : '', 'Searches where a site asked for a robot check', `<b class="num">${n(O.runs.robot)}</b>`)}${vsLine(O.runs.odd ? 'w' : '', 'Searches with results that could not be read', `<b class="num">${n(O.runs.odd)}</b>`)}
    ${vsLine(O.unread.now ? 'w' : '', 'Pages that would not open', `<b class="num">${n(O.unread.now)}</b>`)}${vsLine('', 'Pages opened on a later try', `<b class="num">${n(O.unread.saved)}</b>`)}${vsLine('o', 'Pages opened that did not name the client', `<b class="num">${n(O.left.none)}</b>`)}
    ${O.sites.length ? `<p class="vs-foot">Websites that would not open most: ${O.sites.map(([s, q]) => esc(s) + ' (' + q + ')').join(', ')}.</p>` : ''}</section>`;
  const terms = `<section class="card vs-card" id="vsTerms"><h2>Which names and handles bring real pages</h2><p>From the pages you answered.</p>${O.terms.length ? O.terms.slice(0, 12).map(t => vsLine(t.no > t.ok ? 'w' : '', esc(t.term), `<span class="vs-m">${n(t.ok)} theirs, ${n(t.no)} removed</span>`)).join('') : '<p class="vs-foot">Shows once you answer pages.</p>'}</section>`;
  const both = await crCompare(VS.days);
  return `<div class="vs-bar1"><select data-act="vsstcl" aria-label="Which client"><option value="">All video clients</option>${list.map(c => `<option value="${esc(c.id)}"${VS.scl === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>${kSeg('How far back', 'vsdays', [['30', '30 days'], ['90', '90 days'], ['365', '1 year']], String(VS.days))}<span class="sp"></span><span class="vs-m">Also in Save stats for Claude, without names or links</span></div>
    ${tiles}${both}<div class="vs-two vs-even"><div class="vs-col">${check}${tbl('vsGroups', 'Which search finds them', 'A search with nothing under "only here" adds nothing the others missed.', PP_VIDEO.GROUP, O.group, 1)}${tbl('vsEngs', 'Google, Bing or Yandex', 'How much each site adds.', { google: 'Google', bing: 'Bing', yandex: 'Yandex' }, O.eng, 1)}${O.clips && O.clips.n ? tbl('vsPicFrom', 'Which pictures find them', `${plural(O.clips.n, 'video')} added, ${n(O.clips.searched)} searched, ${n(O.clips.used)} found on another page.`, PP_CLIPS.FROM, O.clips.by, 1) : ''}${vsShelfStats(O.shelf || {})}${tbl('vsKinds', 'How sure, and what you answered', 'Shows which signs can be trusted.', Object.fromEntries(PP_VIDEO.KINDS.map(k => [k, VS_KIND[k][0]])), O.kind)}</div><div class="vs-col">${help}${lost}${terms}</div></div>`;
}

const vsBegin = async p => {
  let r = null; const done = Promise.resolve(p).then(x => { r = x; return x; });
  await Promise.race([done, new Promise(q => setTimeout(q, 700))]);
  if (state.shown === 'video') render(true);
  return done.then(x => { if (!x) toast('That search could not start. Another one may be running in a different PageProof tab.'); if (state.shown === 'video') render(true); return x; }).catch(e => { console.warn('PageProof video search:', e); toast('The search stopped because of an error.'); });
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
  vsclient: (v, el) => { VS.cl = el.value; CR.skip = []; CR.solo = false; VS.all = false; VS.miss = false; VS.sel = ''; render(true); },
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
  vsopenbad: async () => { const l = Object.values((await PP_VIDEO.results(VS.cl)).items).filter(x => x.kind === 'unread' && x.st === 'new' && /^https?:/.test(x.url)); for (const x of l.slice(0, 5)) await api.tabs.create({ url: x.url, active: false }); if (l.length > 5) toast('Opened the first 5. All ' + l.length + ' are in the list under Would not open.'); else toast('Opened in new tabs. Answer them in the list under Would not open.'); },
  vsevery: async v => { await PP_VIDEO.edit(VS.cl, c => { c.every = v; c.everyAt = Date.now(); }); toast(v === 'off' ? 'Repeat is off.' : 'This client is searched again by itself.'); render(true); },
  vssee: v => { VS.cl = v; VS.all = false; VS.card = false; vsGo(); },
  // ---- clients
  vsfind: () => { VS.find = !VS.find; render(true); },
  vsput: async kind => {
    const i = document.querySelector(`[data-vsadd="${kind}"]`); if (!i || !i.value.trim()) { if (i) i.focus(); return; }
    const bad = [], whole = [], id = VS.cl, sites = [], list = i.value.split(/[,\n;]+/).map(x => x.trim()).filter(Boolean);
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
          if (RS_LISTS.wholeSocial(s)) { whole.push(s); continue; }      // only accounts can be approved on a social network
          if (!(c.ok || (c.ok = [])).includes(s)) { c.ok.push(s); sites.push(s); }
        } else { const w = PP_VIDEO.tidy(t), l = c[kind] || (c[kind] = []); if (w && !l.some(x => x.toLowerCase() === w.toLowerCase())) l.push(w); }
      }
    });
    if (bad.length) toast('Not a website: ' + bad.join(', '));
    if (whole.length) toast('All of ' + whole.join(', ') + ' can\'t be approved. Open a post there and approve its account.');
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
  vsremove: async v => { const c = await PP_VIDEO.client(v); if (!c) return; const live = PP_VIDEO.live(); if (await PP_VIDEO.isLive() && (live || await PP_VIDEO.runInfo() || {}).id === v) { toast('Stop its search first.'); return; } const undo = await PP_VIDEO.remove(v); VS.cl = ''; VS.card = false; VS.all = true; toast(c.name + ' and its results were removed.', async () => { await undo(); VS.cl = v; render(true); }); render(true); },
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
  vspub: (v, el) => { VS.pub = el.value; render(true); },
  vspubany: () => { VS.pub = 'any'; render(true); },
  vsst: v => { VS.st = v; VS.kind = 'all'; VS.sel = VS.hold = ''; render(true); },
  vskind: v => { VS.kind = v; render(true); },
  vsfp: v => { closeRowMenu(); VS.fp = VS.fp === v ? '' : v; render(true); if (VS.fp) setTimeout(() => { const i = document.getElementById('vsFpUrl'); if (i) i.focus(); }, 400); },
  vsreport: async v => { closeRowMenu(); await vsReport(v); },
  vsrightrep: async v => { closeRowMenu(); const [c, x] = await vsItem(v); if (!x || !x.real) return; const to = c.id + '|' + PP_VIDEO.linkKey(x.real); await vsMove(v, x.real); await vsReport(to); },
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
  // Hide and Approve: the same choices and the same lists as in All copies.
  cshide: async (v, el) => {
    const [c, x] = await vsItem(v); if (!x) return;
    const y = vsAsCopy(x), S = c.photo ? null : (await PP_VIDEO.sift(c, { [x.k]: { ...x, st: 'new', hand: 0 } })).get(x.k); await RS_LISTS.load();
    const h = (S && S.out === 'hidden') || c.photo ? RS_SITE.entryFor(x.site, x.url, RS_LISTS.hidden) || (y.acct && RS_LISTS.hidden.includes(RS_SITE.tidy(y.acct.key)) ? RS_SITE.tidy(y.acct.key) : '') : '';
    if (!h && y.use === 'social') { if (y.acct) await vsHide(y.acct.key); return; }      // one account, so one press (Undo in the message)
    openRowMenu(el, h ? `<small>Hidden site</small><button data-act="vsunhide" data-v="${esc(h)}">${ic('undo', 16)}<span>Show ${esc(RS_SITE.show(h))} again</span></button>` : `<small>${y.use === 'social' ? 'Hide' : 'Hide this site everywhere'}</small>${hideChoices(y).map(([e, l, d, warn]) => `<button data-act="vshide" data-v="${esc(e)}"${warn ? ` title="${esc(d)}" style="color:var(--bad)"` : ''}>${ic('ban', 16)}<span>${esc(l)}</span></button>`).join('')}`);
  },
  csok: async (v, el) => {
    const [c, x] = await vsItem(v); if (!x) return;
    const y = vsAsCopy(x), who = y.acct ? y.acct.handle : FC.baseOf(x.site), a = esc(v);
    openRowMenu(el, `<small>Approve ${esc(who)}</small><button data-act="vsokay" data-v="one|${a}">${ic('check', 16)}<span>For ${esc(c.name)} only</span></button><button data-act="vsokay" data-v="all|${a}">${ic('check', 16)}<span>For every client</span></button>`);
  },
  // The ⋯ menu.
  vsmenu: async (v, el) => {
    const [c, x] = await vsItem(v); if (!x) return;
    if (c.photo) { const a = esc(v); openRowMenu(el, `<button data-act="vsfp" data-v="${a}">${ic('edit', 16)}<span>${x.fp ? 'Change' : 'Find'} the first publication</span></button><button data-act="vscap" data-v="${esc(x.url)}">${ic('cam', 16)}<span>Capture their page</span></button><button data-act="copytext" data-v="${esc(x.url)}">${ic('link', 16)}<span>Copy their page's link</span></button>`); return; }
    const fp = PP_VIDEO.firstPub(x, VS_CLIPS.get(c.id)), a = esc(v);
    openRowMenu(el, `${x.real ? `<button data-act="vsrightrep" data-v="${a}">${ic('doc', 16)}<span>Use the right story and make the report</span></button>` : `<button data-act="vsreport" data-v="${a}">${ic('doc', 16)}<span>Evidence report</span></button>`}${x.pics ? `<button data-act="vsrp" data-v="${a}">${ic('edit', 16)}<span>Put in the right page</span></button>` : ''}<button data-act="vsfp" data-v="${a}">${ic('edit', 16)}<span>${fp ? 'Change' : 'Find'} the first publication</span></button>${fp ? `<button data-act="copytext" data-v="${esc(fp.url)}">${ic('link', 16)}<span>Copy the first publication link</span></button>` : ''}${PP_SOCIAL.isSocial(x.site) && !PP_VIDEO.listPage(x.url) ? `<button data-act="csacset" data-v="${a}">${ic('edit', 16)}<span>${PP_VIDEO.acctOf(x) ? 'Change' : 'Put in'} who posted it</span></button>` : ''}<button data-act="vscap" data-v="${esc(x.url)}">${ic('cam', 16)}<span>Capture their page</span></button><button data-act="copytext" data-v="${esc(x.url)}">${ic('link', 16)}<span>Copy their page's link</span></button>`);
  },
  vshide: async e => { closeRowMenu(); await vsHide(e); },
  vsunhide: async e => { closeRowMenu(); await RS_LISTS.load(); await RS_LISTS.remove('hidden', e); toast(RS_SITE.show(e) + ' shows again.', async () => { await RS_LISTS.load(); await RS_LISTS.add('hidden', e); render(true); }); render(true); },
  vsokay: async v => {
    closeRowMenu();
    const all = v.startsWith('all|'), [c, x] = await vsItem(v.slice(4)); if (!x) return;
    const y = vsAsCopy(x), base = FC.baseOf(x.site), same = z => y.acct ? (vsAsCopy(z).acct || {}).key === y.acct.key : !PP_SOCIAL.isSocial(z.site) && FC.baseOf(z.site) === base, undo = [], ph = await FC.DB.get('clients', c.name).catch(() => null);
    if (PP_SOCIAL.isSocial(x.site) && !y.acct) return;
    if (y.acct) {
      if (all || ph) undo.push(await FC.approveAccount(y.acct, all ? '' : c.name));
      else if (!(c.okAcc || []).some(a => a.key === y.acct.key)) { const { key, handle, url } = y.acct; await PP_VIDEO.edit(c.id, q => { (q.okAcc || (q.okAcc = [])).push({ key, handle, url }); }); undo.push(() => PP_VIDEO.edit(c.id, q => { q.okAcc = (q.okAcc || []).filter(a => a.key !== key); })); }
    }
    else {
      if (all || ph) undo.push(await FC.approveSite(base, all ? '' : c.name));
      if (!all && !c.photo && !(c.ok || []).includes(base)) { await PP_VIDEO.edit(c.id, q => { (q.ok || (q.ok = [])).push(base); }); undo.push(() => PP_VIDEO.edit(c.id, q => { q.ok = (q.ok || []).filter(s => s !== base); })); }
    }
    let n = 0;
    for (const z of (await PP_WATCH.noPhoto()).filter(z => same(z) && (z.st === 'new' || (c.photo && z.k === x.k && z.client === c.name)) && (all || z.client === c.name))) { n++; undo.push(await PP_WATCH.noPhotoAnswer(z.client, z.k, 'licensed')); }
    for (const q of all ? await PP_VIDEO.clients() : c.photo ? [] : [c]) { const ks = Object.values((await PP_VIDEO.results(q.id)).items).filter(z => same(z) && (z.st === 'new' || (q.id === c.id && z.k === x.k))).map(z => z.k); if (ks.length) { n += ks.length; undo.push(await PP_VIDEO.answer(q.id, ks, 'licensed')); } }
    try { PP_STATS.add('credit.approve'); } catch (e) { /* no stats */ }
    toast(`${y.acct ? y.acct.handle : base} is approved for ${all ? 'every client' : c.name}. ${plural(n, 'page')} marked Licensed.`, async () => { for (const u of undo.reverse()) if (u) await u(); render(true); }); render(true);
  },
  vsmore: () => { VS.max = (VS.max || 60) + 60; render(true); },
  vscap: async v => { await api.runtime.sendMessage({ type: 'captureUrl', url: v, src: 'stolen' }).catch(() => {}); toast('Opening the page to capture it…'); if (state.shown === 'video') csCapWatch(); },
  // After Licensed or Remove the next page opens by itself. Stolen shows its next steps first.
  vsans: async (v, el) => {
    const i = v.indexOf('|'), id = v.slice(0, i), k = v.slice(i + 1), [, x] = await vsItem(v); if (!x) return;
    const s = x.st === el.dataset.s ? 'new' : el.dataset.s, sel = VS.sel, next = csNext(v), undo = await vsAnswer(id, k, s); VS_BEF = null;
    VS.fp = VS.rp = ''; if (VS.hold === v) VS.hold = '';
    if (s === 'stolen' && VS.st === 'new') { VS.hold = v; VS.sel = v; } else if (VS.st !== s) VS.sel = VS.st === 'new' && s === 'new' ? v : next;
    toast(`${(PP_VIDEO.acctOf(x) || {}).handle || x.site}: ${{ stolen: 'Stolen', licensed: 'Licensed', removed: 'Removed', new: 'Back in To review' }[s]}`, async () => { await undo(); VS.sel = sel; VS.hold = ''; render(true); });
    await render(true); csShow();
  },
});
