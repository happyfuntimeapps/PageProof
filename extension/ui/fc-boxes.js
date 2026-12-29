// All copies, simpler (2026-12-23, Ben's picks 1, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13 and 16).
// - The usual order under each client: sites with stolen copies before, then the best matches, then
//   everything else A to Z. Another sort picked in View wins.
// - Every site (or account) stands in one box: its name, warnings and owner once in a slim column on
//   the left, its copies beside it.
// - One ••• button per site and per client, one Filter window, one View window, one "left out" note.

// ---------------------------------------------------------------- the usual order
// Which box a copy belongs to: the site without its sub-site (news.site.com is site.com), or the
// account that posted it. A post with no account yet stands alone.
// On a free or shared host (blogspot.com, beget.tech) every sub-site is somebody else's, so each has its own box.
const bxSite = site => { const s = String(site || '').toLowerCase().replace(/^www\d?\./, ''); return typeof PP_POP !== 'undefined' && (PP_POP.platform(s) || PP_POP.sharedHost(s)) ? s : FC.baseOf(site); };
const bxKey = c => isSoc(c) ? (c.acct ? c.acct.handle + ' on ' + platOf(c).name : c.id) : bxSite(c.site);
const bxSort = c => (isSoc(c) ? (c.acct ? c.acct.handle.replace(/^@/, '') : '~') : bxSite(c.site)).toLowerCase();
// 80% is where Lines up says "almost always the same photo", so a sure copy from there on is a best match.
const BX_BEST = 80;
// low = copies whose company is not worth pursuing: they stay at the bottom of their client.
function bxUsualOrder(rows, low) {
  const box = new Map(), of = new Map();
  for (const c of rows) {
    const k = (c.clientName || '') + '|' + bxKey(c);
    let e = box.get(k);
    if (!e) box.set(k, e = { k, name: bxSort(c), before: false, best: -1, tier: 2 });
    of.set(c, e);
    if (c.known || c.repeat > 0) e.before = true;
    if (c.match === 'same' && c.pct >= BX_BEST && c.pct > e.best) e.best = c.pct;
  }
  for (const e of box.values()) e.tier = e.before ? 0 : e.best >= 0 ? 1 : 2;
  const sure = c => c.match === 'maybe' ? 1 : 0;
  return (a, b) => {
    const x = of.get(a), y = of.get(b);
    return low(a) - low(b) || (x === y ? 0 : x.tier - y.tier || (x.tier === 1 ? y.best - x.best : 0) || x.name.localeCompare(y.name) || (x.k < y.k ? -1 : x.k > y.k ? 1 : 0)) ||
      sure(a) - sure(b) || (b.pct || 0) - (a.pct || 0) || String(b.firstSeen || '').localeCompare(String(a.firstSeen || ''));
  };
}

// ---------------------------------------------------------------- the box of one site
const BOX_IDS = new Map();   // box -> the ids of its copies, for its ••• menu
const bxDots = (act, v, label) => `<button class="btn sm icon bxdots" data-act="${act}" data-v="${esc(v)}" aria-haspopup="menu" aria-label="${esc(label)}" title="${esc(label)}">${ic('dots', 18)}</button>`;
// What every copy of this box shares, so its rows leave it out. { site, skip, pop, box }
function bxShared(b, cs) {
  if (isSoc(cs[0])) return { box: true, soc: true };
  return Object.assign(siteShared(b, cs), { box: true });
}
// The slim column: the name (click folds the box), the warnings, how many copies, the owner, and •••.
function bxSide(b, cs, mk, wide, sh) {
  const c = cs[0], soc = isSoc(c), n = cs.length;
  BOX_IDS.set(mk, cs.map(x => x.id));
  const who = soc ? (c.acct ? c.acct.handle : 'this post') : b;
  const name = soc ? `${platBadge(c, 18)} ${c.acct ? acctHtml(c.acct) : '<b class="nofind">Account not found yet</b>'}` : `<b>${typeof RS_SITE !== 'undefined' && RS_SITE.show && RS_SITE.show(b) !== b ? siteShown(b) : esc(b).replace(/-/g, '-<wbr>')}</b>`;
  const o = !soc && state.fView !== 'owner' ? FCD.ownerOf.get(c.site) : null, own = o && o.real ? o.name : '';
  const bits = [n > 1 ? plural(n, 'copy', 'copies') : '', own ? 'Owner: ' + own : ''].filter(Boolean).join(' · ');
  const tags = soc ? `${c.repeat && c.status === 'new' ? `<span class="tag bad" title="You marked this account stolen before">Marked stolen ${c.repeat === 1 ? 'once' : c.repeat + ' times'} before</span>` : ''}${c.acct ? acctBadges(c) : `<button class="btn sm ghost setacct" data-act="openacct" data-v="${esc(c.id)}">Set account</button>`}` : sh.html;
  return `<div class="scol"><div class="ssite"><button class="ssn" data-act="gtoggle" data-v="${esc(mk)}" aria-expanded="${wide}" title="${esc(who)}. Click to ${wide ? 'fold' : 'open'}.">${name}</button>${tags ? `<span class="stg">${tags}</span>` : ''}<span class="sbt"><small title="${esc(bits)}">${esc(bits)}</small>${bxDots('boxmenu', mk, 'More for ' + who)}</span></div></div>`;
}
// A client's heading: what "Pick all" did now sits behind its •••.
const bxClientDots = k => bxDots('clientmenu', k, 'More for ' + k.replace(/^cc:/, ''));

// ---------------------------------------------------------------- the ••• menus
const bxCopies = ids => { const by = new Map((FCD ? FCD.copies : []).map(c => [c.id, c])); return (ids || []).map(id => by.get(id)).filter(Boolean); };
const bxPickBtn = ids => { const all = ids.every(id => state.picked.includes(id)); return `<button data-act="mpick" data-v="${esc(ids.join('\n'))}">${ic('check', 16)}<span>${ids.length === 1 ? (all ? 'Unpick it' : 'Pick it') : (all ? 'Unpick all ' : 'Pick all ') + ids.length + ' copies'}</span></button>`; };
Object.assign(ACTS, {
  boxmenu: (v, el) => {
    const ids = BOX_IDS.get(v) || [], cs = bxCopies(ids), c = cs[0];
    if (!c) return;
    const soc = isSoc(c), id = esc(c.id), base = FC.baseOf(c.site), who = soc ? (c.acct ? c.acct.handle : '') : base;
    const fresh = cs.filter(x => x.status === 'new').map(x => x.id), all = st => esc(st + '\n' + fresh.join('\n'));
    openRowMenu(el, `${fresh.length > 1 ? `<small>Answer all ${fresh.length} copies here</small>
      <button data-act="mall" data-v="${all('stolen')}" class="mstolen">${ic('warn', 16)}<span>All ${fresh.length} stolen</span></button>
      <button data-act="mall" data-v="${all('licensed')}" class="mlicensed">${ic('check', 16)}<span>All licensed</span></button>
      <button data-act="mall" data-v="${all('removed')}">${ic('ban', 16)}<span>Remove all</span></button>` : ''}
      ${bxPickBtn(ids)}
      ${who ? `<small>Approve ${esc(who)}</small>${c.clientName && cs.every(x => x.clientName === c.clientName) ? `<button data-act="mdo" data-v="okclient|${id}">${ic('check', 16)}<span>For ${esc(c.clientName)} only</span></button>` : ''}<button data-act="mdo" data-v="okall|${id}">${ic('check', 16)}<span>For every client</span></button>` : `<button data-act="openacct" data-v="${id}">${ic('who', 16)}<span>Set the account</span></button>`}
      <small>${soc ? 'Hide' : 'Hide this site'}</small>
      ${hideChoices(c).filter(h => soc || h[1] !== 'Only this account').map(([h, l, d, warn]) => `<button data-act="mhide" data-v="${esc(h)}"${warn ? ` title="${esc(d)}" style="color:var(--bad)"` : ''}>${ic('ban', 16)}<span>${esc(l)}</span></button>`).join('')}
      ${who ? `<hr>${soc ? `<button data-act="openacct" data-v="${id}">${ic('owner', 16)}<span>Who's behind ${esc(who)}</span></button>` : `<button data-act="mdo" data-v="who|${id}">${ic('owner', 16)}<span>Who's behind ${esc(who)}</span></button><button data-act="mdo" data-v="home|${id}">${ic('ext', 16)}<span>Open its home page</span></button>`}` : ''}`);
  },
  clientmenu: (v, el) => {
    const ids = GROUP_IDS.get(v) || [], name = v.replace(/^cc:/, '');
    if (!ids.length) return;
    openRowMenu(el, `${bxPickBtn(ids)}${state.fClient === name ? '' : `<button data-act="mclient" data-v="${esc(name)}">${ic('people', 16)}<span>Show only ${esc(name)}</span></button>`}`);
  },
  mall: async v => { closeRowMenu(); await ACTS.siteall(v); },
  mpick: v => { closeRowMenu(); const ids = v.split('\n'), all = ids.every(id => state.picked.includes(id)); state.picked = all ? state.picked.filter(id => !ids.includes(id)) : [...new Set([...state.picked, ...ids])]; render(true); },
  mclient: v => { closeRowMenu(); state.fClient = v; state.more = 250; render(true); },
});

// A menu that is open stays open when a background redraw changes a number in it.
const bxOpen = k => { const d = document.querySelector(`.found-card [data-dd="${k}"]`); return d && d.open ? ' open' : ''; };

// ---------------------------------------------------------------- what is left out of the list
// One note instead of four lines. Every copy counts once, under the first rule that leaves it out.
state.fAllCtry = false;   // "Show" on Other countries: their copies stand in the list until you leave them out again
const bxLift = fn => { const k = ['htShow', 'fGov', 'fRepost', 'fPerson'], was = k.map(x => state[x]); k.forEach(x => { state[x] = true; }); try { return fn(); } finally { k.forEach((x, i) => { state[x] = was[i]; }); } };
function bxLeftOut(everything) {
  const social = state.fTab === 'social', aside = state.fFilter === 'Set aside', tags = htList(social ? 'social' : 'web');
  const ctry = FCD.countries.length ? FCD.countries.join(' and ').replace(/ and (?=.* and )/g, ', ') : 'no country';
  const K = {
    country: { label: 'Other countries', hint: 'Showing ' + ctry + ' only, and sites without a country ending, like .com', out: !state.fAllCtry, on: !social },
    spam: { label: 'Spam blogs', hint: 'Random addresses on throwaway sites. Nothing was answered for you.', out: state.fSpam === 'hide', on: !social && !aside },
    before: { label: 'Pages already on your stolen before list', hint: 'These exact pages were pursued before', out: !['any', 'only'].includes(state.fKnown), on: !aside, only: true },
    gov: { label: 'Government accounts', hint: 'People and offices in government, and anyone running for office', out: !state.fGov && state.fType !== 'Government', on: social },
    repost: { label: 'Reposts and shares', hint: 'Posts that only share someone else\'s post. The original poster is the lead.', out: !state.fRepost, on: social && !aside },
    person: { label: 'Personal accounts', hint: 'Just a person\'s name, with no company, website or contact details', out: !state.fPerson && state.fType !== 'Person', on: social },
    tags: { label: tags.length === 1 && tags[0] === 'Embed' ? 'Embeds' : 'Tagged ' + tags.join(', '), hint: 'Copies with ' + (tags.length === 1 ? 'this tag' : 'one of these tags') + '. Stolen copies always show.', out: !state.htShow, on: tags.length > 0 },
  };
  const has = {
    country: c => c.status !== 'stolen' && !!ctryHides(c), spam: c => !!c.spam && c.status === 'new', before: c => !!c.known && c.status === 'new',
    gov: c => typeOf(c) === 'Government', repost: c => c.status === 'new' && !!c.rp && c.rp.state === 'repost' && !c.backIn, person: c => typeOf(c) === 'Person' && c.status !== 'stolen',
    tags: c => c.status !== 'stolen' && htTags(c).some(t => tags.includes(t)),
  };
  const ks = Object.keys(K).filter(k => K[k].on), base = bxLift(() => everything.filter(c => !siteHidden(c) && passStatus(c) && passMain(c)));
  for (const k of ks) K[k].n = 0;
  for (const c of base) {
    const mine = ks.filter(k => has[k](c)), k = mine.find(x => K[x].out) || mine[0];
    if (k) K[k].n++;
  }
  return ks.filter(k => K[k].n).map(k => Object.assign({ k }, K[k]));
}
const bxHidChips = xs => `<div class="hidchips">${xs.map(h => `<button class="chip" data-act="showsite" data-v="${esc(h)}" title="Show ${esc(h)} again">${esc(h)} <span aria-hidden="true">↺</span></button>`).join('')}</div>`;
function bxOutNote(outs, recent) {
  const n = outs.filter(o => o.out).reduce((a, o) => a + o.n, 0), back = outs.filter(o => !o.out && !o.only);
  if (!n && !back.length && !recent.length) return '';
  const row = o => `<div class="outrow" data-k="${o.k}"><span title="${esc(o.hint)}">${esc(o.label)}</span><b class="num">${o.n.toLocaleString()}</b>${o.only ? `<button class="linkbtn" data-act="outtog" data-v="${o.k}|1">Show only them</button>` : `<button class="linkbtn" data-act="outtog" data-v="${o.k}|${o.out ? 1 : 0}">${o.out ? 'Show' : 'Leave out again'}</button>`}</div>`;
  return `<details class="ddw right outw" data-dd="out"${bxOpen('out')}><summary class="outsum">${n ? `<b class="num">${n.toLocaleString()}</b> left out` : back.length ? 'Nothing left out' : 'Just hidden'} <u>See</u></summary><div class="ddm outm">
    <small class="ddh">Left out of this list</small>${outs.filter(o => o.out || !o.only).map(row).join('')}
    ${recent.length ? `<details class="justhid"${state.justHidOpen ? ' open' : ''}><summary>Sites you just hid <b class="num">${recent.length}</b></summary>${bxHidChips(recent)}</details>` : ''}
    <p class="outfoot">Nothing here was answered or deleted.</p></div></details>`;
}

// ---------------------------------------------------------------- the four tabs
const BX_MORE = ['Licensed', 'Removed', 'Could not check', 'Set aside', 'All'];
const BX_TIP = { All: 'Every copy except the removed ones', 'Could not check': 'Google said these pages have the exact photo, but PageProof could not open them to compare.', 'Set aside': 'Copies PageProof put away by itself, each with the reason. Bring back puts one in New.', 'Not finished': 'Stolen copies not sent to legal yet. Each one shows the one thing still missing.' };
function bxTabs(cnt) {
  const f = state.fFilter, main = ['New', 'Check later', 'Stolen'], other = !main.includes(f);
  const tip = k => BX_TIP[k] ? ` title="${esc(BX_TIP[k])}"` : '';
  return `<div class="tabs ansbar" role="tablist" aria-label="Status">${main.map(k => `<button role="tab" aria-selected="${f === k}" class="${f === k ? 'on' : ''}" data-act="ffilter" data-v="${k}">${k} <span>${cnt(k)}</span></button>`).join('')}<details class="ddw moretab" data-dd="more"${bxOpen('more')}><summary role="tab" aria-selected="${other}" class="${other ? 'on' : ''}"${other ? tip(f) : ' title="Licensed, Removed, Could not check, Set aside and All"'}>${other ? `${esc(TAB_NAME(f) === 'All' ? 'All copies' : TAB_NAME(f))} <span>${cnt(f)}</span>` : 'More'} <i class="caret" aria-hidden="true">▾</i></summary><div class="ddm moretabs">${BX_MORE.map(k => `<button data-act="ffilter" data-v="${k}" class="${f === k ? 'on' : ''}"${tip(k)}><b>${k === 'All' ? 'All copies' : k}</b><span class="num">${cnt(k)}</span></button>`).join('')}</div></details></div>`;
}

// ---------------------------------------------------------------- the Filter window
const bxSel = (id, label, opts, cur, def) => `<label class="frw"><span class="l">${label}</span><select data-act="fselect" data-v="${id}" aria-label="${esc(label)}" class="${String(cur) !== def ? 'on' : ''}">${opts.map(([k, l]) => `<option value="${esc(String(k))}"${String(cur) === String(k) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
// with = a copy count for each choice as if only that filter changed (as the old quick filters did).
function bxCount(from, patch) { const old = {}; for (const k of Object.keys(patch)) { old[k] = state[k]; state[k] = patch[k]; } try { return from.filter(c => passMain(c) && passStatus(c)).length; } finally { Object.assign(state, old); } }
const bxPills = shownOn => shownOn.slice(0, 2).map(([k, v]) => `<button class="stag" data-act="unfilter" data-v="${k}" title="Turn this filter off">${esc(v)} <span aria-hidden="true">✕</span></button>`).join('') + (shownOn.length > 2 ? `<button class="stag more" data-act="togglefilters" title="${esc(shownOn.slice(2).map(x => x[1]).join(', '))}">+${shownOn.length - 2} more</button>` : '');
function bxFilter(env) {
  const { everything, all, social, rows, on, outs, recent } = env, open = state.showFilters;
  const btn = `<button class="ddb cmd fltb${open ? ' on' : ''}${on ? ' chosen' : ''}" data-act="togglefilters" aria-expanded="${open}" aria-haspopup="dialog">${cmdIc(CMD.filter)}<b>Filter</b>${on ? ` <b class="num fln">${on}</b>` : ''} <span class="caret" aria-hidden="true">▾</span></button>`;
  if (!open) return `<div class="fltw">${btn}</div>`;
  const live = all.filter(c => c.status !== 'removed'), newL = live.filter(c => c.status === 'new' && !ruleHidden(c));
  const qn = p => bxCount(all, p), qnK = p => bxCount(everything.filter(visible0), p);
  // A filter that would show nothing stays out of the way, unless it is on.
  const ck = (label, n, isOn, act, v, more = '') => n || isOn ? `<div class="frw"><label><input type="checkbox" data-act="${act}" data-v="${v}"${isOn ? ' checked' : ''}><span>${label}</span></label>${more}<span class="n num">${n.toLocaleString()}</span></div>` : '';
  const only = (what, v, isOn) => `<button class="fonly${isOn ? ' on' : ''}" data-act="qtoggle" data-v="${v}" aria-pressed="${isOn}" title="Show only ${what}">Only</button>`;
  const show = [
    ck('Found today', qn({ fWhen: 'today', fFilter: 'New' }), state.fWhen === 'today', 'ftoday', '1'),
    !social && (RS_STOLEN.items.length || newL.some(stolenBefore)) ? ck('Stolen before', qnK({ fKnown: 'any' }), state.fKnown === 'any', 'qtoggle', 'known') : '',
    ck(social ? 'Known stolen accounts' : 'Repeat offenders', qn({ fRepeat: true, fFilter: 'New' }), state.fRepeat, 'qtoggle', 'repeat'),
    RS_STOLEN.items.length ? ck('On my stolen before list', qnK({ fKnown: 'only' }), state.fKnown === 'only', 'qtoggle', 'knownonly') : '',
    !social ? ck('Big sites (top 10K)', newL.some(c => c.popL >= 3) ? qn({ fPop: '10k' }) : 0, state.fPop === '10k', 'qtoggle', 'bigsite') : '',
    ck('Published in the last 3 months', qn({ fFresh: true, fFilter: 'New' }), state.fFresh, 'qtoggle', 'fresh'),
    !social ? ck('Suspicious sites', qn({ fRisk: 'sus' }), state.fRisk === 'sus', 'qtoggle', 'sus') : '',
    ck('Selling something', qn({ fShop: true }), state.fShop, 'qtoggle', 'shop'),
    ck('Company named', qn({ fCo: true }), state.fCo, 'qtoggle', 'co'),
    ck('Credit removed', qn({ fCredit: 'removed' }), state.fCredit === 'removed', 'qtoggle', 'credit'),
    !social ? ck('Known bad sites', newL.some(c => c.bad) ? qn({ fBad: true }) : 0, state.fBad, 'qtoggle', 'badsite') : '',
  ].join('');
  const htB = bxLift(() => all.filter(c => passStatus(c) && passMain(c))), tab = social ? 'social' : 'web', cnt = htCounts(htB), hid = htList(tab);
  const nOf = k => (outs.find(o => o.k === k) || { n: 0 }).n, others = hid.filter(n => n !== 'Embed' || social);
  const spamCs = everything.filter(c => c.spam && c.status === 'new' && !siteHidden(c) && !ctryHides(c)), spamSites = [...new Set(spamCs.map(c => FC.baseOf(c.site)))];
  const emb = social ? 0 : htB.filter(c => c.status !== 'stolen' && htTags(c).includes('Embed')).length;
  const link = (k, label, val) => `<button class="frw flk${state.wSet === k ? ' on' : ''}" data-act="fsetup" data-v="${k}" aria-expanded="${state.wSet === k}"><span>${label}</span><span class="n">${val ? esc(val) + ' ' : ''}<i class="caret" aria-hidden="true">▾</i></span></button>`;
  const leave = [
    social ? '' : ck('Other countries', nOf('country'), !state.fAllCtry, 'outck', 'country'),
    social ? '' : ck('Embeds', emb, hid.includes('Embed') && !state.htShow, 'qtoggle', 'hideembed', only('embeds', 'embedded', state.fUse === 'embedded')),
    social ? '' : ck('Spam blogs', spamCs.length, state.fSpam === 'hide', 'outck', 'spam', only('spam blogs', 'spam', state.fSpam === 'only')),
    !social && RS_STOLEN.items.length ? ck('Ones on my stolen before list', qn({ fKnown: 'only' }), state.fKnown === 'hide', 'qtoggle', 'knownhide') : '',
    social && state.fType !== 'Government' ? ck('Government accounts', nOf('gov'), !state.fGov, 'outck', 'gov') : '',
    social ? ck('Reposts and shares', nOf('repost'), !state.fRepost, 'outck', 'repost') : '',
    social && state.fType !== 'Person' ? ck('Personal accounts', nOf('person'), !state.fPerson, 'outck', 'person') : '',
    link('tags', social ? 'Tags' : 'Other tags', others.length ? others.length + ' left out' : 'None'),
    recent.length ? link('hid', 'Sites you just hid', String(recent.length)) : '',
  ].join('');
  const setup = [
    social ? '' : link('ctry', 'Countries to show', FCD.countries.length > 2 ? FCD.countries.length + ' countries' : FCD.countries.map(c => ({ 'United States': 'US', 'United Kingdom': 'UK', 'Puerto Rico': 'PR' })[c] || c).join(', ')),
    social ? '' : link('pursue', 'Foreign sites we can pursue', FCD.pursue.length ? String(FCD.pursue.length) : ''),
    spamSites.length && !social ? `<button class="frw flk" data-act="spamhide" data-v="${esc(spamSites.join('\n'))}" title="Hides the whole sites, so new made-up addresses stay out too. Undo brings them back."><span>Hide all ${spamSites.length === 1 ? 'of ' + esc(spamSites[0]) : spamSites.length + ' spam sites'}</span></button>` : '',
    `<a class="frw flk" href="#hidden"><span>All hidden sites</span><span class="n" aria-hidden="true">›</span></a>`,
  ].join('');
  const years = [...new Set(everything.map(c => (FCD.photos.get(c.photo) || {}).year).filter(Boolean))].sort((a, b) => b - a), any = ['Any', 'Any'];
  const narrow = [
    bxSel('fWhen', 'Found', Object.entries(WHEN).map(([k, v]) => [k, v[0]]), state.fWhen, 'any'),
    bxSel('fMatch', 'Match', [['any', 'All'], ['exact', 'Exact (95% or more)'], ['strong', 'Strong (80% or more)'], ['loose', 'Loose (less than that)']], state.fMatch, 'any'),
    bxSel('fClient', 'Client', [any, ...[...new Set([...everything.map(c => c.clientName || 'Client unknown'), ...(state.fClient === 'Any' ? [] : [state.fClient])])].sort().map(n => [n, n])], state.fClient, 'Any'),
    bxSel('fYear', 'Photo year', [any, ...years.map(y => [y, y])], state.fYear, 'Any'),
    bxSel('fQuarter', 'Quarter', [any, [1, 'Q1'], [2, 'Q2'], [3, 'Q3'], [4, 'Q4']], state.fQuarter, 'Any'),
    ...(social ? bxAcctSels(everything) : [bxSel('fUse', 'Used as', [any, ...Object.entries(FC.USE).map(([k, v]) => [k, v[0]])], state.fUse, 'Any'),
      bxSel('fRisk', 'Site check', [any, ['ok', 'Looks normal'], ['watch', 'Worth a look'], ['sus', 'Suspicious']], state.fRisk, 'Any'),
      bxSel('fPop', 'Site size', [any, ['1k', 'Top 1K (biggest)'], ['10k', 'Top 10K or bigger'], ['100k', 'Top 100K or bigger'], ['1m', 'Top 1M or bigger'], ['small', 'Small sites only']], state.fPop, 'Any')]),
    bxSel('fCredit', 'Credit', [any, ['kept', 'Credits your client'], ['removed', 'Credit removed'], ['', 'Not checked yet']], state.fCredit, 'Any'),
  ].join('');
  return `<div class="fltw">${btn}<div class="fwin" id="fltWin" role="dialog" aria-label="Filter">
    <div class="fwg">
      <section class="fwc" data-for="show"><h3>Show only</h3>${show || '<p class="faint">Nothing to pick here right now.</p>'}</section>
      <section class="fwc" data-for="leave"><h3>Leave out</h3>${leave}<h3>Set up once</h3>${setup}</section>
      <section class="fwc" data-for="narrow"><h3>Narrow down</h3>${narrow}</section>
    </div>
    ${bxSetup({ everything, cnt, hid, social, recent })}
    <div class="fwf"><span><b class="num">${rows.length.toLocaleString()}</b> ${rows.length === 1 ? 'copy' : 'copies'} showing</span><button class="linkbtn" data-act="fsetup" data-v="key" aria-expanded="${state.wSet === 'key'}">What do the icons mean?</button><button class="linkbtn" data-act="fnormal">Back to normal</button></div>
  </div></div>`;
}
// The Social media tab's own filters: platform, and what the account's profile says.
function bxAcctSels(everything) {
  const xs = everything.filter(c => visible(c) && passStatus(c)), n = (k, v) => { const was = state[k]; state[k] = v; try { return xs.filter(passMain).length; } finally { state[k] = was; } };
  const opt = (k, v, l) => [v, l + (v === 'Any' ? '' : ' (' + n(k, v) + ')')];
  const plats = new Map(); for (const c of xs) { const p = platOf(c); plats.set(p.key, p.name); }
  if (state.fPlat !== 'Any' && !plats.has(state.fPlat)) plats.set(state.fPlat, state.fPlat);
  const countries = [...new Set(xs.map(countryOfAcct).filter(x => x !== 'nk'))].sort();
  const busy = FCD.accts ? [...FCD.accts.values()].filter(e => e.copies.some(x => x.status === 'new') && !(FCD.acctInfo || {})[e.key]).length : 0;
  const any = ['Any', 'Any'];
  return [
    bxSel('fPlat', 'Platform', [any, ...[...plats].sort((a, b) => a[1].localeCompare(b[1])).map(([k, l]) => opt('fPlat', k, l))], state.fPlat, 'Any'),
    bxSel('fVer', 'Verified', [any, opt('fVer', 'real', 'Really verified (not bought)'), opt('fVer', 'paid', 'Paid check (X blue, Meta Verified)'), opt('fVer', 'gold', 'Organisation (X gold check)'), opt('fVer', 'grey', 'Government (grey check)'), opt('fVer', 'meta', 'Instagram/Facebook check'), opt('fVer', 'yes', 'Verified by the site'), opt('fVer', 'no', 'No check'), opt('fVer', 'nk', 'Not known')], state.fVer, 'Any'),
    bxSel('fFol', 'Followers', [any, ...PP_SOCIAL.FOL_BANDS.map(([, , l], i) => opt('fFol', String(i), l)), opt('fFol', 'nk', 'Not known')], state.fFol, 'Any'),
    bxSel('fType', 'Account type', [any, ...TYPES.map(t => opt('fType', t, t)), opt('fType', 'nk', 'Not known')], state.fType, 'Any'),
    bxSel('fCountry', 'Country', [any, ...countries.map(t => opt('fCountry', t, t)), opt('fCountry', 'nk', 'Not known')], state.fCountry, 'Any'),
    busy ? `<p class="faint">${plural(busy, 'account')} still being read</p>` : '',
  ];
}
// The part of the window that opens under the three lists: one setting at a time.
function bxSetup({ everything, cnt, hid, social, recent }) {
  const k = state.wSet;
  if (!k) return '';
  if (k === 'tags') {
    const names = HT_TAGS.map(t => t[0]).filter(n => (social || n !== 'Embed') && (cnt.get(n) || hid.includes(n)));
    return `<div class="fwset" data-for="tags"><b>Leave out copies tagged</b><div class="fwtags">${names.length ? names.map(n => `<label><input type="checkbox" data-act="htag" data-v="${esc(n)}"${hid.includes(n) ? ' checked' : ''}>${htChip(n)}<span class="num faint">${(cnt.get(n) || 0).toLocaleString()}</span></label>`).join('') : '<span class="faint">No copies here carry a tag.</span>'}</div>
      <div class="row"><label class="fwkeep"><input type="checkbox" data-act="htkeep"${state.htKeep ? ' checked' : ''}> Keep these left out next time</label><button class="btn sm" data-act="htclear"${hid.length ? '' : ' disabled'}>Show every tag</button><span class="faint">Stolen copies always show.</span></div></div>`;
  }
  if (k === 'hid') return recent.length ? `<div class="fwset" data-for="hid"><b>Sites you just hid. Click one to show it again.</b>${bxHidChips(recent)}</div>` : '';
  if (k === 'key') return `<div class="fwset" data-for="key">${bxKeyHtml()}</div>`;
  if (social) return '';
  const outC = c => c.status !== 'removed' && !siteHidden(c) && c.status !== 'stolen' && !!ctryHides(c);
  if (k === 'ctry') {
    const outList = [...new Set(everything.filter(outC).map(ctryHides))].sort();
    const list = [...new Set([...everything.map(c => c.country).filter(Boolean), ...Object.values(FC.COUNTRY)])].filter(c => !FCD.countries.includes(c) && !outList.includes(c)).sort();
    return `<div class="fwset countries" data-for="ctry"><b>Countries to show</b><div class="row">${FCD.countries.map(c => `<button class="chip on" data-act="hidecountry" data-v="${esc(c)}" title="Stop showing copies from ${esc(c)}">${esc(c)} <span aria-hidden="true">✕</span></button>`).join('')}<select aria-label="Show another country" data-act="showcountrysel" class="chip"><option value="">＋ Show a country</option>${[...outList, ...list].map(c => `<option value="${esc(c)}">${esc(c)}${outList.includes(c) ? ' (has copies)' : ''}</option>`).join('')}</select></div><span class="faint">Only a country web address ending (.au, .co.uk, .de ...) leaves a copy out. Sites ending in .com, .net, .org and the like always show.</span></div>`;
  }
  if (k === 'pursue') {
    // Sites kept out by their country ending, most copies first, so one press says "We can pursue this site".
    const m = new Map(); for (const c of everything) if (outC(c)) { const b = FC.pursueKey(c.site); m.set(b, (m.get(b) || 0) + 1); }
    const outSites = [...m].sort((a, b) => b[1] - a[1]);
    return `<div class="fwset countries pursue" data-for="pursue"><b>Foreign sites with a US company you can go after. Their copies always show.</b><div class="row">${FCD.pursue.map(b => `<button class="chip on" data-act="unpursue" data-v="${esc(b)}" title="Stop pursuing ${esc(b)}: its copies follow the country rule again">${esc(b)} <span aria-hidden="true">✕</span></button>`).join('') || '<span class="faint">No sites yet</span>'}<input id="pursueIn" type="text" class="chip" placeholder="dailymail.co.uk" aria-label="Site you can pursue"><button class="btn sm" data-act="pursueadd">Add site</button></div>
      ${outSites.length ? `<div class="row"><span class="faint">Left out by country:</span>${outSites.slice(0, 8).map(([b, n]) => `<button class="chip" data-act="pursuesite" data-v="${esc(b)}" title="We can pursue ${esc(b)}: show its ${n} ${n === 1 ? 'copy' : 'copies'}">${esc(b)} <span class="num faint">${n}</span> ＋</button>`).join('')}</div>` : ''}</div>`;
  }
  return '';
}

// ---------------------------------------------------------------- the View window
function bxView(social) {
  const seg = (id, opts, cur) => `<div class="vseg" role="radiogroup">${opts.map(([k, l, t]) => `<button role="radio" aria-checked="${cur === k}" class="${cur === k ? 'on' : ''}" data-act="${id === 'dense' ? 'fdense' : 'fset'}" data-v="${id === 'dense' ? k : id + '|' + k}"${t ? ` title="${esc(t)}"` : ''}>${l}</button>`).join('')}</div>`;
  const views = social ? [['account', 'Account'], ['client', 'Client'], ['photo', 'Photo'], ['site', 'Platform'], ['found', 'When found'], ['list', 'None']] : [['client', 'Client'], ['photo', 'Photo'], ['site', 'Site'], ['owner', 'Site owner'], ['found', 'When found'], ['list', 'None']];
  // Outside Group by Client the usual order is Best claims first, so only one of the two shows there.
  const usual = state.fView === 'client', cur = !usual && state.fSort === 'norm' ? 'act' : state.fSort;
  const sorts = [...(usual ? [['norm', 'Usual order', social ? 'Accounts stolen before, then the best matches, then A to Z' : 'Sites stolen before, then the best matches, then A to Z']] : []), ['act', 'Best claims'], ['pct', 'Lines up most'], ['newest', 'Newest'], ...(social ? [['fol', 'Most followers']] : [['risk', 'Most suspicious'], ['pop', 'Biggest site', 'Biggest websites first (Tranco top 1 million list)']])];
  const size = state.fDense ? '1' : state.fLarge ? '2' : '0';
  return `<details class="ddw right vieww" data-dd="view"${bxOpen('view')}><summary class="ddb cmd">${cmdIc(CMD.cols)}<b>View</b> <span class="caret" aria-hidden="true">▾</span></summary><div class="ddm vwin">
    <small class="ddh">Group by</small>${seg('fView', views, state.fView)}
    <small class="ddh">Sort by</small>${seg('fSort', sorts, cur)}
    <small class="ddh">Row size</small>${seg('dense', [['2', 'Large', 'The biggest pictures'], ['0', 'Roomy', 'Big pictures, every detail on its own line'], ['1', 'Compact', 'Smaller pictures, more copies on the screen']], size)}
    <small class="ddh">Columns</small><div class="vcols">${FCOLS.map(([k, l]) => `<label><input type="checkbox" data-act="fcol" data-v="${k}"${state.fCols[k] ? ' checked' : ''}> ${esc(l)}</label>`).join('')}</div>
    <small class="ddh">Download a spreadsheet</small><div class="vseg"><button data-act="fcsv">Every copy</button><button data-act="exportstolen" title="With claim details">Stolen copies</button></div></div></details>`;
}

Object.assign(ACTS, {
  fsetup: v => { state.wSet = state.wSet === v ? '' : v; render(true); },
  fselect: (v, el) => ACTS.fset(v + '|' + el.value),
  fnormal: () => { state.fAllCtry = false; state.htShow = false; ACTS.unfilter('all'); },
  // "Show" and "Leave out again" on one kind of copy. v = kind|1 (show) or kind|0.
  outtog: v => {
    const [k, on] = v.split('|'), show = on === '1';
    state.more = 250;
    if (k === 'before') return ACTS.qtoggle('knownonly');
    if (k === 'gov') return ACTS.fgov('', { checked: show });
    if (k === 'repost') return ACTS.frepost('', { checked: show });
    if (k === 'person') return ACTS.fperson('', { checked: show });
    if (k === 'tags') return ACTS.htshow(on);
    if (k === 'spam') state.fSpam = show ? 'show' : 'hide'; else state.fAllCtry = show;
    state.fz = null; render(true);
  },
  outck: (v, el) => ACTS.outtog(v + '|' + (el && el.checked ? 0 : 1)),   // ticked in the Filter window = left out
});
state.wSet = '';
// The Filter window closes with a click outside it or Esc, and keeps the keyboard's place while it is open.
function bxCloseFilter() {
  if (!state.showFilters) return;
  state.showFilters = false; state.wSet = '';
  const w = document.getElementById('fltWin'), b = document.querySelector('.fltb');
  if (w) w.remove();
  if (b) { b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); }
}
let bxFocus = null;
document.addEventListener('click', e => {
  if (!state.showFilters || !e.target.closest) return;
  const t = e.target.closest('.fwin [data-act]');
  if (t) bxFocus = [t.dataset.act, t.dataset.v];
  if (!e.target.closest('.fltw, .stag.more, #toast, dialog, #rowMenu') && e.target.isConnected) bxCloseFilter();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.showFilters && document.getElementById('fltWin')) { e.stopPropagation(); bxCloseFilter(); const b = document.querySelector('.fltb'); if (b) b.focus(); } }, true);
function bxAfter() {
  const win = document.getElementById('fltWin');
  if (win) win.style.setProperty('--fw-top', Math.round(win.getBoundingClientRect().top) + 'px');   // it never reaches past the window's bottom
  if (!bxFocus || !state.showFilters) { bxFocus = null; return; }
  const [a, v] = bxFocus, w = document.getElementById('fltWin'); bxFocus = null;
  if (!w || (document.activeElement && document.activeElement !== document.body)) return;
  const el = [...w.querySelectorAll('[data-act]')].find(x => x.dataset.act === a && x.dataset.v === v);
  if (el) el.focus({ preventScroll: true });
}
