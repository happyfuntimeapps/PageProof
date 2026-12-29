// The copy details: one copy in a window in the middle of the screen (2026-12-23, Ben's picks; it
// was a panel on the right before). Pictures first, then what matters, then three columns: Your
// client's photo, Their copy, The site (or The account). "More" beside a title opens everything
// PageProof knows about that part below. The answer buttons stay at the bottom.
// The window sizes itself to the screen in copy-pop.css: always the same size on the same screen,
// so the buttons never move from one copy to the next, and the pictures take the room that is left.
// Calm look: a picture address short enough for one line: the site, then the file name.
const shortPic = u => { const t = String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, ''); const parts = t.split('/'); return parts.length > 3 ? parts[0] + '/…/' + parts[parts.length - 1].slice(-48) : t.slice(0, 80); };
// Same photo or article on the sister sites of the copy you just marked Stolen.
const ppSisBar = () => state.sis ? `<div class="bulk sis"><div style="flex:1 1 300px;min-width:0"><b>Same ${state.sis.same ? 'photo' : 'article'} on ${plural(state.sis.sites.length, 'sister site')} of ${esc(state.sis.owner)}</b><div style="font-size:13px;opacity:.85;overflow-wrap:anywhere">${esc(state.sis.sites.slice(0, 5).join(', '))}${state.sis.sites.length > 5 ? '…' : ''}</div></div><button class="btn" data-act="sisall">Mark ${state.sis.ids.length === 1 ? 'it' : 'all ' + state.sis.ids.length} stolen too</button><button class="btn" data-act="sisno">Not now</button></div>` : '';
// The pane that holds Approve and Hide: the site, or the account on social media.
const ppPopWho = () => { const c = FCD && FCD.copies.find(x => x.id === state.open); return c && isSoc(c) ? 'acct' : 'site'; };
function ppPopTo(id) {
  const el = document.getElementById(id), sc = document.getElementById('dscroll');
  if (el && sc) sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 12;
}
const cpCopy = (v, what) => `<button class="cp-cp" data-act="copytext" data-v="${esc(v)}" title="Copy ${what}" aria-label="Copy ${what}">${ic('copies', 14)}</button>`;
const cpTag = (col, t, tip) => `<span class="tag ${col}"${tip ? ` title="${esc(tip)}"` : ''}>${esc(t)}</span>`;
// One column: a picture, a name, More, rows of "name: value", small buttons (beside the name on a
// wide screen, so the pictures get that room; below the rows on a laptop).
function cpCol(col, i, title, rows, btns, pane) {
  return `<section class="cp-c ${col}"><h3>${ic(i, 18)}<span>${title}</span></h3><button class="cp-more${state.dTab === pane ? ' on' : ''}" data-act="dpane" data-v="${pane}" aria-expanded="${state.dTab === pane}" aria-controls="cpPane-${pane}" aria-label="More: ${title}">More</button>
    <dl>${rows.filter(r => r && r[1]).map(([k, v, tip]) => `<dt>${k}</dt><dd${tip ? ` title="${esc(tip)}"` : ''}>${v}</dd>`).join('')}</dl>
    <div class="cp-b">${btns.filter(Boolean).join('')}</div></section>`;
}
// 2026-12-24 (Ben): the registration date stands under the number. Not known: it says so, with a small
// box right there to type it in. A likely date from the folder name waits in the box for a Save.
function cpRegDate(p, reg) {
  const r = reg || {}, id = 'date:' + p.id, typed = /^Typed in/.test(r.dateFrom || '');
  if (r.date && state.regAdd !== id) {
    const from = typed ? 'Typed in by you' : 'Read from ' + String(r.dateFrom || r.from || 'the folder name').replace(/^Folder name: /, 'the folder name ');
    return ['Reg. date', `<b>${esc(regDay(r.date))}</b>${p.folder ? `<button class="cp-num1" data-act="cpdatefix" data-v="${esc(id)}" title="Type a different registration date">Change</button>` : ''}`, 'Registration date. ' + from];
  }
  if (!p.folder) return r.va || r.app ? ['Reg. date', '<span class="faint">Not known</span>'] : null;
  const val = r.date || r.maybe || '';
  const tip = r.date ? 'What you type wins over the folder name, for every photo of this registration.' + (typed ? ' Empty it to go back to the folder name.' : '')
    : r.maybe ? 'The one other date in the folder name. Nothing says it is the registration date, so it only counts once you press Save.'
      : 'No registration date found. Type it from the certificate: it is saved for every photo of this registration.';
  return ['Reg. date', `${r.date ? '' : `<span class="faint">${r.maybe ? 'Maybe' : 'Not known'}</span>`}<span class="cp-add date"><input id="cpDateIn" placeholder="Like 11.3.20" aria-label="Registration date" autocomplete="off"${val ? ` value="${esc(val.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$2/$3/$1'))}"` : ''}><button data-act="cpdate" data-v="${esc(regFold(p, r))}"${typed ? ` data-typed="${esc(r.dateFolder)}"` : ''}>Save</button></span>`, tip];
}
// The registration line(s): the numbers, or how it stands, and the date.
function cpReg(p, reg, dmg) {
  if (!p || !(p.rel || reg)) return [];
  const date = cpRegDate(p, reg);
  const num = (v, what) => `<b class="cp-num">${esc(v)}</b>${cpCopy(v, what)}`;
  if (reg && reg.va) return [['Registration', num(reg.va, 'the registration number') + cpTag('ok', 'Registered')], date, reg.app ? ['Application', num(reg.app, 'the application number')] : null];
  if (reg && reg.app) return [['Application', num(reg.app, 'the application number')], ['Registration', cpTag('warn', 'Applied, not registered yet')], date];
  if (state.regAdd === p.id) return [['Registration', `<span class="cp-add"><input id="regIn" placeholder="VA 1-234-567 or 1-12345678901" aria-label="Registration or application number"><button data-act="addreg" data-v="${esc(p.folder)}">Save</button></span>`, 'Saved once for the whole folder. Add the date too if you know it: VA 1-234-567 reg 11.3.20'], reg && reg.date ? date : null];
  const add = p.rel ? `<button class="cp-num1" data-act="cpreg" data-v="${esc(p.id)}" title="Type in the registration or application number" aria-label="Add the number"><span class="lg">Add the number</span><span class="sm">Add</span></button>` : '';
  const still = dmg && dmg.lvl === 'warn' && !dmg.their;
  const soon = dmg && dmg.end && Date.now() <= dmg.end.getTime();
  return [['Registration', still || soon ? cpTag('warn', 'Not registered yet, still time', 'No registration number found yet. Filing within 3 months of publishing keeps statutory damages.') + add : cpTag('grey', 'No number found', dmg && dmg.text || 'PageProof looked in the folder names and the Excel files in this folder and the folders above it.') + add], (still || soon) && !(reg && reg.date) ? null : date];
}
async function drawer(list) {
  if (!state.open) return '';
  const c = FCD.copies.find(x => x.id === state.open);
  if (!c) return '';
  if (state.dTabFor !== c.id) { state.dTabFor = c.id; state.dTab = ''; state.regAdd = ''; state.cpType = null; state.acctEdit = ''; }
  const soc = isSoc(c);
  const p = FCD.photos.get(c.photo);
  const [reg, path, doubles] = [p ? await FC.regFor(p) : null, p ? await FC.pathOf(p) : '', p ? await FC.doublesQuick(p, () => { if (state.open === c.id && state.shown === 'found') drawPanel(); }) || [] : []];
  PP_STEP('building the copy window');
  const o = FCD.ownerOf.get(c.site);
  const f = FCD.facts.get(c.site);
  const clients = [...FCD.clients.keys()].sort();
  const [kinds, logR] = await Promise.all([siteKinds(), api.storage.local.get(['log', 'fcReports']).catch(() => ({}))]);
  const kind = kinds[FC.baseOf(c.site)] || '';
  const pub = PP_CHECKS.pubDate(p);
  const hits = PP_CHECKS.rules(c, kind, c.pf);
  const capturedAt = [c.url, ...(c.alts || []), c.rp && c.rp.post].filter(Boolean).map(u => PP_CHECKS.captureOf(logR.log, u)).find(Boolean) || c.packAt || null;
  if (typeof acctOnOpen === 'function' && soc && c.acct) acctOnOpen(c).then(r => { if (r && state.open === c.id) { FCD_STALE = true; renderAuto(); } }).catch(() => {});
  if (needsPostCheck(c) && !POST_BUSY.has(c.id)) postCheck(c).then(() => { if (state.open === c.id) renderAuto(); }).catch(() => {});
  else if (!c.pf && !PF_BUSY.has(c.id)) readTheirPage(c).then(() => { if (state.open === c.id) renderAuto(); }).catch(() => {});
  const ck = checksParts(c, reg, kind, hits, pub, capturedAt);
  // 2026-12-02 (Ben): no claim steps after Stolen. The legal portal lines show only when asked for.
  const clHtml = c.status === 'stolen' && state.portalFor === c.id && typeof ppPortalCard === 'function' ? await ppPortalCard(c, p, reg) : '';
  const sz = c.w && p && p.w ? (Math.abs(c.w / c.h - p.w / p.h) / (p.w / p.h) > 0.06 ? 'cropped' : (c.w * c.h) / (p.w * p.h) > 1.15 ? 'bigger copy' : (c.w * c.h) / (p.w * p.h) < 0.85 ? 'smaller copy' : 'same size') : '';
  const idx = list.indexOf(c.id);
  // "Look at these": only problems, each with where to go next.
  const look = [];
  if (linkCardOf(c)) look.push(['bad', 'warn', 'Only in a link preview', LINK_CARD(c), 'openpost', 'Open post']);
  else if (notInPost(c) || (coverShut(c) && c.removedBy === 'postcheck')) look.push(['bad', 'warn', 'Not seen in the post', NOT_IN_POST(c), 'openpost', 'Open post']);
  else if (FC.coverOut(c)) look.push(['warn', 'warn', 'Different picture', COVER_OUT, 'openpost', 'Open post']);
  else if (coverWait(c)) look.push(['warn', 'maybe', 'Checking the post', COVER_WAIT, 'openpost', 'Open post']);
  // 2026-12-02 (Ben): "Maybe the same" sits in the line under the pictures; the yellow box is for real problems.
  if (c.risk.level === 'sus') look.push(['bad', 'warn', 'Suspicious site', c.risk.why.join(' · '), 'dtab', 'See why', 'site']);
  else if (c.risk.level === 'watch') look.push(['warn', 'warn', 'Worth a look', c.risk.why.join(' · '), 'dtab', 'See why', 'site']);
  if (c.credit === 'removed') look.push(['copy', 'nocredit', 'Credit removed', 'Your client\'s photo carries a copyright line in its hidden data. Their copy has none.']);
  if (soc && c.rp && c.rp.state === 'repost') look.push(['warn', 'repeat', `${rpWord(c)} of ${origName(c)}'s post`, 'This account only passed someone else\'s post along. The original poster is the lead. See The post, More.', 'dtab', 'The post', 'sum']);
  else if (soc && PP_REPOST.profileOnly(c) && !(c.rp && c.rp.post)) look.push(['warn', 'warn', 'Link goes to the account page, not the post', RP_BUSY.has(c.id) ? 'Finding the post now…' : 'PageProof looks for the exact post in your browser. See The post, More.', 'dtab', 'The post', 'sum']);
  if (soc && !c.acct) look.push(['warn', 'who', 'Account not found yet', 'The link doesn\'t show who posted it. Paste it in, or let PageProof look in your browser.', 'dtab', 'Set account', 'acct']);
  if (c.xGone) look.push([c.status === 'stolen' ? 'bad' : 'warn', 'warn', X_GONE_WORD(c), X_GONE_TEXT(c), 'openpost', 'Open post']);
  else if (c.spam && c.spam[0] === FC.ADULT_WHY) look.push(['bad', 'warn', 'Adult site', 'Their page has ' + c.spam.slice(1).join(', ') + '. It is hidden with the spam blogs. Nothing was answered for you.', 'spamhide', 'Hide all of ' + esc(FC.baseOf(c.site)), esc(FC.baseOf(c.site))]);
  else if (c.spam && (c.spam[0] === FC.LIST_ADULT_WHY || c.spam[0] === FC.LIST_GAMBLE_WHY)) look.push(['bad', 'warn', c.spam[0] === FC.LIST_ADULT_WHY ? 'Known adult site' : 'Gambling or dating site', 'This site is on a free public list of ' + (c.spam[0] === FC.LIST_ADULT_WHY ? 'adult' : 'gambling and dating') + ' sites. It is hidden with the spam blogs. Nothing was answered for you.', 'spamhide', 'Hide all of ' + esc(FC.baseOf(c.site)), esc(FC.baseOf(c.site))]);
  else if (c.spam && c.spam[0] === FC.WALL_WHY) look.push(['warn', 'warn', 'Their page hides behind a check', 'When PageProof read it, their page only showed a "Checking your browser" screen, and the photo comes from another site. Sites like this often hide adult or scam pages. It is hidden with the spam blogs. Nothing was answered for you.']);
  else if (c.spam && c.spam[0] === FC.PAGE_GONE_WHY) look.push(['warn', 'warn', 'Their page is gone', 'When PageProof read it, their page answered "Page not found". It is hidden with the spam blogs. Nothing was answered for you.']);
  else if (c.spam) look.push(['warn', 'warn', 'Looks like a spam blog', c.spam.join(' · ') + '. Nothing was answered for you.', 'spamhide', 'Hide all of ' + esc(FC.baseOf(c.site)), esc(FC.baseOf(c.site))]);
  if (c.known) look.push(['bad', 'repeat', 'On your stolen-before list', 'This exact page is on your list of links stolen before (tracking tags, http or https, www and the end slash ignored). You already pursued it, so it stays out of New until you press the Stolen before quick filter. Nothing was answered for you.']);
  if (soc && c.repeat && c.status === 'new') look.push(['bad', 'repeat', `Known account: marked stolen ${c.repeat === 1 ? 'once' : c.repeat + ' times'} before`, `You marked ${c.acct.handle}'s posts stolen before${c.repeatAt && c.repeatAt.length ? ' (' + c.repeatAt.slice(-3).map(shortDate).join(', ') + ')' : ''}.`, 'dtab', 'Account', 'acct']);
  else if (c.repeat && c.status === 'new') look.push(['bad', 'repeat', 'Repeat offender', `${c.repeat} stolen on this site before. ${c.knownN ? `${c.repeatWho} has ${c.knownN === 1 ? 'a link' : c.knownN + ' links'} on your stolen-before list.` : `You already marked copies on ${c.repeatWho} as Stolen.`}`]);
  for (const h of hits.filter(h => h.lvl === 'stop' || h.lvl === 'warn')) look.push([h.lvl === 'stop' ? 'bad' : 'warn', 'warn', 'Firm rule: ' + PP_CHECKS.LVL[h.lvl][0], h.text, 'dtab', 'Rules', soc ? 'acct' : 'site']);
  // 2026-12-23 (Ben): "Not registered yet, still time" and "No number found" stand on the Registration
  // line under Your client's photo, so they are not repeated here.
  const noNum = !reg || !(reg.va || reg.app || reg.date);
  // Actual Damages stands first (2026-12-28, Ben: the firm almost never takes these).
  if (ck.dmg && ck.dmg.lvl === 'bad') look.unshift(['bad', 'clock', 'Actual Damages', 'Registered too late for statutory', 'dtab', 'Dates', 'our']);
  else if (ck.dmg && ['warn', 'unk'].includes(ck.dmg.lvl) && !(noNum && !ck.dmg.their)) look.push(['warn', 'clock', ck.dmg.title.replace(/^(Damages: unknown),.*/, '$1'), ck.dmg.text, 'dtab', 'Dates', 'our']);
  if (!c.clientName) look.push(['warn', 'who', 'Client unknown', 'Set the client under Your client\'s photo.']);
  // Next round picks 3, 4 and 6.
  if (typeof NX !== 'undefined') {
    NX.camSoon(p);
    if (!soc && !c.upl) NX.readUpload(c).then(got => { if (got && state.open === c.id) renderAuto(); }).catch(() => {});
    const bc = NX.beforeCam(c, p);
    if (bc) look.push(['bad', 'clock', 'Posted before your client took it', bc.text, 'compare', 'Compare']);
  }
  const view = state.dView || 'side';
  // 4.9: social sites nearly all refuse to show inside PageProof, so "The post" shows instead
  // of the live page (unless you press "Try the live preview anyway").
  const livePage = !soc || state.forcePage === c.id;
  const ourSrc = oursImg(p), theirSrc = theirImg(c);
  const size = (w, h) => w ? `<i class="num">${w} × ${h}</i>` : '';
  const viewer = view === 'page' ? (livePage ? pageBoxHtml(c) : postCard(c))
    : view === 'slide' ? `<div class="dslide" style="--cut:${state.slide}%"><img data-our="${esc(c.photo)}" src="${ourSrc}" alt="Your client's photo"><img class="top" src="${theirSrc}" alt="Their copy" referrerpolicy="no-referrer"><span class="lab l">Your client's</span><span class="lab r">Theirs</span><i class="handle" aria-hidden="true"></i><input type="range" min="0" max="100" value="${state.slide}" data-act="dslide" aria-label="Slide between your client's photo and theirs"></div>`
    : `<div class="pair"><div class="frame ours"><img data-our="${esc(c.photo)}" src="${ourSrc}" alt="Your client's photo"><span class="lab">Your client's${size(p && p.w, p && p.h)}</span></div><div class="frame theirs"><img src="${theirSrc}" alt="Their copy" referrerpolicy="no-referrer"><span class="lab">Theirs${size(c.w, c.h)}</span></div></div>`;
  if (!FCD) await loadFC();        // something cleared it while the details were being read

  // ---- the title line
  const addr = String(c.url || '').replace(/^https?:\/\/(www\.)?/, ''), tail = addr.slice(addr.indexOf('/') < 0 ? addr.length : addr.indexOf('/'));
  const title = soc ? (c.acct ? acctHtml(c.acct) : 'Account not found yet') : siteShown(c.site);
  const sub = soc ? `<span>${esc(postWord(c))}</span>${c.acct ? ` · <a href="${safeUrl(c.acct.url)}" target="_blank" rel="noreferrer">Open account</a>` : ''}` : `<a class="curl" href="${safeUrl(c.url)}" target="_blank" rel="noreferrer" data-act="openlink" title="${esc(c.url)}"><span>${esc(tail.length > 1 ? tail : addr)}</span></a>`;
  const badge = soc ? platBadge(c, 40) : `<span class="cp-fav" aria-hidden="true">${esc((String(c.site || '?').replace(/^www\./, '')[0] || '?').toUpperCase())}</span>`;
  const weak = idx >= 0 && WEAK_OUT ? `, then ${plural(WEAK_OUT, 'weak Maybe')}. The weak Maybes are folded at the bottom of the list. Open that fold to step through them too.` : '';

  // ---- the line under the pictures: their website, how sure it is, what to look at
  const goUrl = soc ? linkOf(c) : c.url;
  const go = /^https?:/i.test(goUrl || '') ? `<a class="cp-go" href="${safeUrl(goUrl)}" target="_blank" rel="noreferrer" data-act="openlink" title="${esc(goUrl)}">${ic('globe', 19)}<span>${soc ? 'See the post on ' + esc(platOf(c).name) : 'See it on their website'}</span>${ic('ext', 16)}</a>` : '<span class="cp-go off">No link to their page</span>';
  const maybe = c.match === 'maybe', hasPct = c.pct != null && c.pct >= 0;
  const why = maybe && typeof ppMaybeWhy === 'function' ? ppMaybeWhy(c) : '';
  const emb = typeof embedOf === 'function' ? embedOf(c) : '';
  const how = why || [emb ? 'Embed from ' + emb : FC.USE[c.use][0], sz].filter(Boolean).join(', ');
  const same = `<div class="cp-match${maybe ? ' maybe' : ''}"><span class="cp-ring" style="--v:${hasPct ? c.pct : 100}%"${hasPct ? ` data-gloss="Lines up" aria-label="${c.pct}% lines up"` : ''}><b class="num">${hasPct ? c.pct + '%' : maybe ? '?' : ic('check', 20, 3)}</b></span><div><b>${FC.coverOut(c) ? 'Different picture' : coverWait(c) ? 'Different picture so far' : maybe ? 'Maybe the same' : 'Same photo'}</b><small title="${esc(how + (why ? '' : '. ' + FC.USE[c.use][1]))}">${esc(how)}</small></div></div>`;
  // They stand on the line beside "Same photo". When their names need more than that line has (by the
  // letters, and the icon and button of each), they get a row of their own: many = on every screen,
  // mid = up to 2199 wide, some = on a laptop. A laptop shows the names alone: the reason is in the
  // tip, and a click does what the button does on a wide screen.
  const lookN = look.length, abc = look.reduce((n, l) => n + l[2].length, 0);
  const room = (abc + 22 * lookN > 130 ? ' many' : abc + 22 * lookN > 90 ? ' mid' : '') + (abc + 9 * lookN > 58 ? ' some' : '');
  const lookBox = lookN ? `<div class="cp-look${room}" id="lookbox" role="group" aria-label="Look at these (${lookN})">${look.map(([col, i, t, s, act, b, v]) => `<div class="it" tabindex="0" title="${esc(t + (s ? '. ' + s : ''))}"><span class="ico ${col}">${ic(i, 18)}</span><div><b>${esc(t)}</b>${s ? `<small class="lkwhy">${esc(s)}</small>` : ''}</div>${act ? `<button data-act="${act}"${v ? ` data-v="${v}"` : ''}>${b}</button>` : ''}</div>`).join('')}</div>` : '';

  // ---- the three columns
  const pf = c.pf, up = typeof NX !== 'undefined' ? NX.uploadOf(c) : null, pd = pdOf(c);
  const engines = (c.engines || []).map(e => ({ google: 'Google Lens', yandex: 'Yandex', bing: 'Bing' }[e] || e)).join(', ');
  const info = ' <span class="cp-i" aria-hidden="true">ⓘ</span>';
  const credit = c.credit === 'removed' ? ['Credit', cpTag('copy', 'Credit removed'), 'Your client\'s photo carries a copyright line in its hidden data. Their copy has none.']
    : pf && pf.ok && pf.credit ? ['Credit', `<span class="cp-t">${esc(pf.credit)}</span>`, pf.credit]
      : ['Credit', PF_BUSY.has(c.id) || !pf ? '<span class="faint">Reading their page…</span>' : !pf.ok ? '<span class="faint">Their page could not be read</span>' : pf.imgFound ? 'No credit line' : '<span class="faint">Not found on their page</span>', pf && !pf.ok ? pf.why || '' : ''];
  const L = typeof picLink === 'function' ? picLink(c) : null, pic = (L && L.url) || c.img;
  const picRow = ['Image URL', /^https?:/i.test(pic || '') ? `<a class="cp-a picaddr" href="${safeUrl(pic)}" target="_blank" rel="noreferrer" title="${esc(pic)}"><span>${esc(shortPic(pic))}</span>${ic('ext', 13)}</a>${cpCopy(pic, 'the image link')}` : '<span class="faint">Only the search site\'s small preview</span>'];
  const dated = pd && pd.ms ? [soc ? 'Posted' : 'Went up', `<b>${esc(PP_CHECKS.fmt(new Date(pd.ms)))}</b>${info}`, PP_POSTDATE.said(pd).replace(/^./, x => x.toUpperCase())]
    : up ? ['Uploaded', `<b>${esc((up.month || up.server).text)}</b>${info}`, up.month ? 'From the month folder in their picture\'s address' : 'The date their server gives for the file. It can be later than the real upload when a site saves its pictures again.'] : null;
  const found = ['Found', esc(shortDate(c.firstSeen) + (engines ? ', on ' + engines : '')), 'First found by ' + byName(c.by || 'a search') + (c.times > 1 ? '. Seen ' + c.times + ' times, last ' + shortDate(c.lastSeen).toLowerCase() : '')];
  const stop = p ? (isStopped(c) ? `<button data-act="stopphoto" data-v="${esc(c.id)}" title="This photo is not searched any more">Search it again</button>` : `<button data-act="stopphoto" data-v="${esc(c.id)}" title="${esc(STOP_TIP)}">Stop searching</button>`) : '';
  const col1 = cpCol('our', 'cam', 'Your client\'s photo', [
    ['Client', c.clientName ? `<b class="cp-t">${esc(c.clientName)}</b>` : `<select data-act="setclient" aria-label="Set the client"><option value="">Client unknown. Set…</option>${clients.map(n => `<option>${esc(n)}</option>`).join('')}</select>`],
    ['File', `<span class="cp-t">${esc(c.photoName)}</span>`, c.photoName],
    pub ? ['Published', esc(PP_CHECKS.fmt(pub.date)), 'From ' + pub.from] : null,
    ...cpReg(p, reg, ck.dmg),
    p && isStopped(c) ? ['Searching', cpTag('warn', 'Not searched any more')] : null,
  ], [path ? `<button data-act="copytext" data-v="${esc(path)}" title="${esc(path)}"><span class="lg">Copy </span>Drive path</button>` : '', stop], 'our');
  const col2 = cpCol('their', 'copies', soc ? 'The post' : 'Their copy', [
    dated, found, soc ? null : credit, soc && c.credit === 'removed' ? credit : null, picRow,
    c.credit === 'kept' ? ['Hidden data', esc(CREDIT.kept)] : null,
  ], [`<span class="keptline cp-kept" id="keptline" data-id="${esc(c.id)}"></span>`, c.credit ? '' : '<button data-act="checkcredit" title="Compare the copyright line hidden in both photo files">Hidden data</button>'], 'sum');
  const co = typeof ppCoOf === 'function' ? ppCoOf(c) : null;
  const coName = o && o.real ? [`<a class="cp-a" href="#owners" data-act="gowner" data-v="${esc(o.key)}"><b class="cp-t">${esc(o.name)}</b></a>`, o.kind + (o.sites.length > 1 ? ' · ' + plural(o.sites.length, 'site') : '')]
    : co ? [`<b class="cp-t">${esc(co.n)}</b>`, co.why || ''] : f && f.names && f.names[0] ? [`<span class="cp-t">Probably ${esc(f.names[0])}</span>`, 'Read off their site'] : ['<span class="faint">Not looked up yet</span>', ''];
  const popN = typeof PP_POP !== 'undefined' && c.pop != null ? [c.pop ? `Number ${c.pop.toLocaleString()} in the world` : 'Not in the top 1 million', PP_POP.tier(c.pop).label + '. From the Tranco list of the 1 million most visited websites.'] : typeof PP_POP !== 'undefined' && PP_POP.platform(c.site) ? ['On a big shared platform', 'The platform is huge, but this page belongs to one user or seller, so no rank is shown.'] : null;
  const risk = c.bad ? [cpTag('bad', c.bad.label), c.bad.why] : [c.risk.level === 'ok' ? `<span class="cp-ok">${RISK.ok[0]}</span>` : cpTag(c.risk.level === 'sus' ? 'bad' : 'warn', RISK[c.risk.level][0]), c.risk.why.join(' · ')];
  const ai = soc && typeof infoOf === 'function' ? infoOf(c) : null;
  const whoBtns = [soc && !c.acct ? '<button data-act="dtab" data-v="acct">Set account</button>' : '', soc && !c.acct ? '' : '<button data-act="openok">Approve</button>', soc && !c.acct ? '' : '<button data-act="openhide">Hide</button>'];
  const col3 = soc ? cpCol('site', 'owner', 'The account', [
    ['Account', c.acct ? `<b class="cp-t">${esc(c.acct.handle)}</b>` : '<span class="cp-warn">Not found yet</span>'],
    co ? ['Company', coName[0], coName[1]] : null,
    ai && ai.followers != null ? ['Followers', esc(Number(ai.followers).toLocaleString())] : null,
    ['Stolen before', c.acct ? (c.repeat ? `<b class="cp-bad">${plural(c.repeat, 'time')}</b>` : 'Never') : ''],
    ['Site check', risk[0], risk[1]],
  ], [c.acct ? `<a href="${safeUrl(c.acct.url)}" target="_blank" rel="noreferrer">Open account</a>` : '', ...whoBtns], 'acct')
    : cpCol('site', 'globe', 'The site', [
      ['Company', coName[0], coName[1]],
      ['Kind', kindSelect(c, kind)],
      popN ? ['Popularity', esc(popN[0]), popN[1]] : null,
      ['Site check', risk[0], risk[1]],
      c.country && !/^(us|united states)$/i.test(c.country) ? ['Country', esc(c.country)] : null,
    ], [`<a href="#who" data-act="gowho" data-v="${esc(c.id)}">Who's behind it</a>`, ...whoBtns], 'site');

  // ---- More: everything else, one pane per column
  const pane = (k, name, html) => `<section class="dpane" id="cpPane-${k}" data-tab="${k}" aria-label="${name}"${state.dTab === k ? '' : ' hidden'}><header><h3>${name}</h3><button data-act="dpane" data-v="${k}">Show less</button></header><div class="cp-p">${html}</div></section>`;
  const facts = html => /\S/.test(html) ? `<dl class="facts">${html}</dl>` : '';
  const paneOur = pane('our', 'Your client\'s photo', `<div>${facts(`
      ${path ? `<dt>In Drive</dt><dd>${esc(path)}</dd>` : ''}
      ${doubles.length > 1 ? `<dt>Double</dt><dd><div style="border:1px solid var(--accent);background:var(--accent-soft);border-radius:10px;padding:8px 10px;font-size:14px"><b>You have ${doubles.length} versions of this photo</b>${doubles.map(d => `<br>${esc(d.name)}${d.w ? ' (' + d.w + ' × ' + d.h + ')' : ''}${d.id === p.id ? ' · <b>this one</b>' : ''}`).join('')}<br><b style="color:var(--copy)">Note them all in the claim.</b></div></dd>` : ''}`)}${p && reg ? `<section class="dsec"><div class="dsh">Copyright registration</div>${regBox(p, reg)}</section>` : ''}</div><div>${ck.damages}</div>`);
  const paneSum = pane('sum', soc ? 'The post' : 'Their copy', `<div>${facts(`
      <dt>Seen</dt><dd>${shortDate(c.firstSeen)}${c.lastSeen && c.lastSeen !== c.firstSeen ? ' → ' + shortDate(c.lastSeen) : ''}, ${c.times > 1 ? c.times + ' times' : 'once'}${c.by ? `<br><span class="muted" style="font-size:13px">First found by ${esc(byName(c.by))}${c.engines && c.engines.length ? ' on ' + c.engines.map(e => ({ google: 'Google Lens', yandex: 'Yandex', bing: 'Bing' }[e] || esc(e))).join(', ') : ''}</span>` : ''}</dd>
      ${/^https?:/i.test(c.img || '') ? '' : `<dt>Their picture</dt><dd>The search site's small preview <span class="muted" style="font-size:13px">(PageProof did not get the picture from their page itself)</span>${!isSoc(c) && c.onPage === 'unknown' ? '<br><span class="muted" style="font-size:13px">Their page could not be read, so this stays a Maybe until you look.</span>' : ''}</dd>`}
      ${soc ? `<dt>The post's picture</dt><dd>${isSoc(c) ? `<span class="muted" style="font-size:13px">${FC.coverOut(c) ? 'The post was not opened: the search site\'s picture of it is a different photo.' : POST_BUSY.has(c.id) || !c.postChk ? 'Checking the post\'s own picture…' : c.postChk.state === 'seen' ? `The post's own picture matches (${c.postChk.pct}% lines up).` : c.postChk.state === 'notSeen' ? `<b style="color:var(--bad)">${c.postChk.browser === 'notSeen' ? 'None of the post\'s pictures is this photo.' : `The post's own ${c.postChk.video ? 'video cover' : 'picture'} is a different photo.`}</b>` : c.postChk.state === 'unsure' ? 'The post\'s picture looks close but not clearly the same. Compare closely.' : 'The post\'s own pictures could not be read (sign in to Facebook or Instagram in this browser so PageProof can look).'}${c.postChk && c.postChk.pic ? ` <a href="${safeUrl(c.postChk.pic)}" target="_blank" rel="noreferrer">See it</a>` : ''}${c.postChk ? ` · <a href="#" data-act="postagain">Check again</a>` : ''}</span>` : ''}</dd>` : ''}
      ${picLinkRow(c, true)}
      ${typeof NX !== 'undefined' ? NX.uploadRow(c) : ''}
      ${c.title ? `<dt>Title</dt><dd>${esc(c.title)}</dd>` : ''}
      ${c.alts && c.alts.length ? `<dt>Same page at</dt><dd class="mono altlist" style="font-size:12px;overflow-wrap:anywhere">${c.alts.map(u => `<a href="${safeUrl(u)}" target="_blank" rel="noreferrer">${esc(u)}</a>`).join('<br>')}<div class="faint" style="font-family:inherit;font-size:12px">Other addresses for this one page (phone version, share links). One answer covers them all.</div></dd>` : ''}
      ${c.orig && c.orig !== c.url ? `<dt>Link as found</dt><dd class="mono" style="font-size:12px;overflow-wrap:anywhere"><a href="${safeUrl(c.orig)}" target="_blank" rel="noreferrer">${esc(c.orig)}</a><div class="faint" style="font-family:inherit;font-size:12px">The address exactly as the search site gave it. PageProof took the tracking tags off the end (like ?utm_source=…); it is the same page.</div></dd>` : ''}
      ${c.credit ? `<dt>Hidden data</dt><dd>${CREDIT[c.credit]}</dd>` : ''}
      ${c.rp && c.rp.x ? `<dt>Real post</dt><dd class="mono" style="font-size:12px;overflow-wrap:anywhere"><a href="${safeUrl(c.rp.post)}" target="_blank" rel="noreferrer">${esc(c.rp.post)}</a><div class="faint" style="font-family:inherit;font-size:12px">X says this account posted it. The name in a search site\'s link can be wrong.</div></dd>` : ''}
      <dt>${c.rp && c.rp.x ? 'Link as found' : 'Page'}</dt><dd class="mono" style="font-size:12px;overflow-wrap:anywhere"><a href="${safeUrl(c.url)}" target="_blank" rel="noreferrer">${esc(c.url)}</a></dd>`)}
    ${typeof NX !== 'undefined' ? NX.iaLine(c) : ''}</div><div>${soc && (view !== 'page' || livePage) ? postCard(c) : ''}${ck.page}</div>`);
  const paneWho = soc ? pane('acct', 'The account', `<div>${acctPane(c)}</div><div>${ck.rules}</div>`)
    : pane('site', 'The site', `<div><dl class="facts">
      ${o && o.real ? `<dt>Site owner</dt><dd><a href="#owners" data-act="gowner" data-v="${esc(o.key)}" style="font-weight:600">${esc(o.name)}</a><br><span class="muted" style="font-size:13px">${esc(o.kind)}${o.sites.length > 1 ? ' · ' + FCD.copies.filter(x => o.sites.includes(x.site) && x.status !== 'removed').length + ' copies on their sites' : ''}</span></dd>` : ''}
      ${c.bad ? `<dt>Known bad site</dt><dd><b style="color:var(--bad)">${esc(c.bad.label)}</b><br><span class="muted" style="font-size:13px">${esc(c.bad.why)}</span></dd>` : ''}
      ${typeof PP_POP !== 'undefined' && c.pop != null ? `<dt>How popular</dt><dd>${esc(PP_POP.tier(c.pop).label)}${c.pop ? ` <span class="muted">· number ${c.pop.toLocaleString()} in the world</span>` : ''}<br><span class="muted" style="font-size:13px">${c.pop ? 'From the Tranco list of the 1 million most visited websites.' : 'Not in the Tranco list of the 1 million most visited websites.'}</span></dd>` : typeof PP_POP !== 'undefined' && PP_POP.platform(c.site) ? `<dt>How popular</dt><dd>On a big shared platform<br><span class="muted" style="font-size:13px">The platform is huge, but this page belongs to one user or seller, so no rank is shown.</span></dd>` : ''}
      <dt>Site check</dt><dd>${RISK[c.risk.level][0]}${c.risk.why.length ? `<br><span class="muted" style="font-size:13px">${esc(c.risk.why.join(' · '))}</span>` : ''}</dd>
      ${countryRow(c)}
    </dl></div><div>${ck.rules}
    <details class="hidebox" id="okbox"><summary><b>Is this site allowed to use the photo?</b> <span class="muted" style="font-size:13px">Approve it</span></summary>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
      ${c.clientName ? `<button class="lookup" style="text-align:left;cursor:pointer" data-act="approvesite" data-v="client"><span style="color:var(--ok);display:inline-flex">${ic('check', 20)}</span><span><b>Approved for ${esc(c.clientName)} only</b><br><span class="muted" style="font-size:13px">${esc(FC.baseOf(c.site))} may use this client's photos. Other clients' photos there still show as new.</span></span></button>` : ''}
      <button class="lookup" style="text-align:left;cursor:pointer" data-act="approvesite" data-v="all"><span style="color:var(--ok);display:inline-flex">${ic('check', 20)}</span><span><b>Approved for every client</b><br><span class="muted" style="font-size:13px">${esc(FC.baseOf(c.site))} may use any client's photos (a partner, a wire service, your own site).</span></span></button>
      <span class="faint" style="font-size:13px">Copies on an approved site are marked Licensed by themselves, now and in every later search. Change it in Settings › Site lists.</span></div></details>
    <details class="hidebox" id="hidebox"><summary><b>Don't want results from this site?</b> <span class="muted" style="font-size:13px">Hide it</span></summary>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">${hideChoices(c).map(([v, l, d]) => `<button class="lookup" style="text-align:left;cursor:pointer" data-act="hidesite" data-v="${esc(v)}"><span style="color:var(--bad);display:inline-flex">${ic('ban', 20)}</span><span><b>${esc(l)}</b><br><span class="muted" style="font-size:13px">${esc(d)}</span></span></button>`).join('')}
      <span class="faint" style="font-size:13px">Hidden sites never show again in any search. Bring them back from Settings › Site lists.</span></div></details></div>`);

  // ---- the answers
  const ans = (v, name, key, tip) => `<button class="btn ${v}" data-act="dverdict" data-v="${v}" title="${tip}"><b>${name}</b><kbd class="akey" aria-hidden="true">${key}</kbd></button>`;
  const answers = c.status === 'removed' ? '<div class="cp-st"><span class="tag grey">Removed</span><span class="muted">Hidden from your results. It won\'t come back for this photo.</span><button class="btn" data-act="putback">Put back</button></div>'
    : ['stolen', 'licensed'].includes(c.status) ? `<div class="cp-st">${tagFor(c)}<button class="btn" data-act="changeans" title="Clear this answer and choose again">Change answer</button></div>${c.status === 'stolen' && typeof clFoot === 'function' ? clFoot(c) : ''}`
      : `<div class="dans" role="group" aria-label="Your answer. Choose one and the next copy opens here">${ans('stolen', 'Stolen', 'Y', 'Stolen (key Y)')}${ans('licensed', 'Licensed', 'L', 'Licensed (key L)')}${ans('removed', 'Remove', 'N', 'Remove (key N)')}${c.status === 'later' ? '' : ans('later', 'Check later', 'C', 'Not sure yet: move it to Check later (key C)')}${ans('skip', 'Skip', '→', 'Skip (key →)')}</div>
      ${c.status === 'later' ? `<button class="btn" data-act="rowans" data-v="new|${esc(c.id)}">Back to New</button>` : ''}`;
  return `<aside class="cpop" role="dialog" aria-modal="true" aria-label="Copy details" id="drawer" data-for="${esc(c.id)}" data-st="${esc(c.status)}"><div class="cpwin">
  <img class="cp-glow" data-our="${esc(c.photo)}" src="${ourSrc}" alt="" aria-hidden="true">
  <header class="dhead"><div class="cp-id">${badge}<div><h2 class="dtitle"><span>${title}</span>${tagFor(c)}</h2><div class="cp-u">${sub}</div></div></div>
    <div class="cp-seg" role="radiogroup" aria-label="Picture view">${[['side', 'Side by side'], ['slide', 'Slider'], ['page', soc ? 'The post' : 'Their page']].map(([k, l]) => `<button role="radio" aria-checked="${view === k}" class="${view === k ? 'on' : ''}" data-act="dview" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="cp-nv"><button class="o" data-act="dstep" data-v="-1" aria-label="Previous copy"${idx > 0 ? '' : ' disabled data-why="This is the first copy in the list."'}>${ic('chev', 16)}</button><span class="num"${weak ? ` title="${esc(idx + 1 + ' of ' + list.length + weak)}"` : ''}>${idx >= 0 ? `${idx + 1} of ${list.length.toLocaleString()}` : ''}</span><button class="o" data-act="dstep" data-v="1" aria-label="Next copy"${idx >= 0 && idx < list.length - 1 ? '' : ' disabled data-why="This is the last copy in the list."'}>${ic('chev', 16)}</button><button class="o x" data-act="closedrawer" aria-label="Close" title="Close (Esc)">${ic('x', 16)}</button></div></header>
  <div class="dscroll" id="dscroll" tabindex="-1"><div class="cp-fold${view === 'page' ? ' page' : ''}">
    ${ppSisBar()}
    <div class="dview">${viewer}</div>
    <div class="cp-v">${go}${same}${lookBox}<button class="cp-cl" data-act="compare">${ic('layers', 16)} Compare closely</button></div>
    <div class="cp-cols">${col1}${col2}${col3}</div></div>
    ${clHtml}${paneOur}${paneSum}${paneWho}
  </div>
  <footer class="dfoot">${answers}<span class="sp"></span><button class="btn sm cp-rep" data-act="evidence" aria-label="Evidence report">${ic('doc', 16)}<span class="lg">Evidence report</span><span class="sm" aria-hidden="true">Report</span></button><button class="btn sm" data-act="capturecopy">${ic('capture', 16)}<span>Capture</span></button><button class="btn sm icon" data-act="dmore" data-v="${esc(c.id)}" aria-label="More choices" title="More choices">${ic('dots', 16)}</button></footer>
  </div></aside>`;
}

Object.assign(ACTS, {
  // Open one part's details, below the columns (no redraw). dpane = the More buttons: a second press closes it.
  dtab: v => {
    v = v === 'page' ? 'sum' : v;
    state.dTab = v;
    const d = document.getElementById('drawer'); if (!d) return;
    d.querySelectorAll('.cp-more').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-expanded', on); });
    d.querySelectorAll('.dpane').forEach(p => { p.hidden = p.dataset.tab !== v; });
    if (v) ppPopTo('cpPane-' + v); else document.getElementById('dscroll').scrollTop = 0;
  },
  dpane: v => ACTS.dtab(state.dTab === v ? '' : v),
  cpreg: async v => { state.regAdd = v; await drawPanel(); const i = document.getElementById('regIn'); if (i) i.focus(); },
  cpdatefix: async v => { state.regAdd = v; state.cpType = null; await drawPanel(); const i = document.getElementById('cpDateIn'); if (i) { i.focus(); i.select(); } },
  cpdate: async (v, el) => {
    const i = document.getElementById('cpDateIn'), t = i ? i.value.trim() : '';
    if (t ? !(await FC.setRegDate(v, t)) : !(el && el.dataset.typed && await FC.setRegDate(el.dataset.typed, ''))) { if (i) i.focus(); return toast('Type a date like 11.3.20 or 11/03/2020.'); }
    state.regAdd = ''; state.cpType = null; dropFC();
    toast(t ? 'Registration date saved for every photo of this registration.' : 'Typed date removed. The folder name is read again.'); render(true);
  },
  // Closing goes back to the list, at the copy you were looking at last.
  closedrawer: async () => {
    const id = state.open; state.open = ''; await drawPanel();
    const r = id && !state.open && view.querySelector(`.crow[data-v="${CSS.escape(id)}"]`);
    if (r) { const b = r.getBoundingClientRect(); if (b.top < 120 || b.bottom > innerHeight) r.scrollIntoView({ block: 'center' }); }
  },
});

// A press outside the window closes it (only when it also started there: letting go of a dragged
// text pick or slider outside does not).
let cpDown = null;
document.addEventListener('pointerdown', e => { cpDown = e.target; }, true);
document.addEventListener('click', e => { if (e.target.id === 'drawer' && cpDown === e.target) ACTS.closedrawer(); });
// The list behind stays put while the mouse wheel is over the window or beside it.
document.addEventListener('wheel', e => {
  const d = e.target.closest && e.target.closest('#drawer'); if (!d) return;
  for (let n = e.target; n && n !== d; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return;
  e.preventDefault();
}, { passive: false });
document.addEventListener('keydown', e => {
  const d = document.getElementById('drawer'); if (!d || document.querySelector('dialog[open], .gl-peek')) return;
  if (e.target.matches && e.target.matches('.cp-add input')) {   // Enter saves, Esc puts it back as it was
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); e.target.nextElementSibling.click(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); state.regAdd = ''; state.cpType = null; e.target.value = e.target.defaultValue; document.getElementById('dscroll').focus({ preventScroll: true }); drawPanel(); }
    if (e.key !== 'Tab') return;
  }
  // Tab stays inside the window.
  if (e.key === 'Tab') {
    const f = [...d.querySelectorAll('a[href],button:not([disabled]),input,select,summary,[tabindex="0"]')].filter(x => x.offsetParent);
    if (!f.length) return;
    const at = document.activeElement, first = f[0], last = f[f.length - 1];
    if (!d.contains(at) || (e.shiftKey ? at === first : at === last)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    return;
  }
  // S: side by side or the slider.
  if ((e.key === 's' || e.key === 'S') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !e.target.closest('input,textarea,select,[contenteditable]')) { e.preventDefault(); ACTS.dview(state.dView === 'slide' ? 'side' : 'slide'); }
}, true);
// What you are typing stays when the window is drawn again behind you (a check that finished, the list
// catching up). Called after every draw, beside ppKeptLine.
document.addEventListener('input', e => { const i = e.target; if (i.matches && i.matches('.cp-add input')) state.cpType = { copy: state.open, id: i.id, v: i.value, at: i.selectionStart, on: true }; });
for (const ev of ['pointerdown', 'focusin']) document.addEventListener(ev, e => { if (state.cpType && !(e.target.closest && e.target.closest('.cp-add'))) state.cpType.on = false; }, true);
function cpKeepTyping() {
  const t = state.cpType, i = t && t.copy === state.open && document.getElementById(t.id);
  if (!i) return;
  if (i.value !== t.v) i.value = t.v;
  if (t.on && document.activeElement !== i) { i.focus({ preventScroll: true }); i.setSelectionRange(t.at, t.at); }
}
// A laptop shows a warning's name alone: a click on it, or Enter, does what its button does.
const cpWarn = it => { const b = it.querySelector('button'); if (b && !b.offsetParent) b.click(); };
document.addEventListener('click', e => { const it = e.target.closest('.cp-look .it'); if (it && !e.target.closest('button')) cpWarn(it); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('.cp-look .it')) { e.preventDefault(); e.stopPropagation(); cpWarn(e.target); } }, true);
// The window takes the keyboard when it opens, so Page Down and the space bar scroll it, not the list.
new MutationObserver(() => {
  const s = document.getElementById('dscroll'), at = document.activeElement;
  document.documentElement.classList.toggle('cp-open', !!s);
  if (s && (!at || at === document.body || at.closest('.crow'))) s.focus({ preventScroll: true });
}).observe(document.getElementById('view'), { childList: true });
