// Copies found › Credit search in the calm look (design batch 8). Tabs: Search now (any client by hand, the live
// search, the search sites, four tiles, the last searches, wordings that find copies), Clients
// (every client with its wordings, a panel per client) and Credit but no photo.
// The searching itself is PP_WATCH in fc-watch.js; this file only shows it and saves the settings.
const CREDIT_TABS = ['clients', 'stats'];
// 2026-12-30 (Ben): one Credit search page for every client (ui/pp-creditpage.js, #credit). What is left here:
// the weekly searches of the photo clients with their wordings (#credit?tab=clients) and their numbers
// (#credit?tab=stats).
const crHalf = who => `<div class="wseg kseg cr-half" role="group" aria-label="Whose work">${[['video', 'Video clients', '#video?tab=stats'], ['photo', 'Photo clients', '#credit?tab=stats']].map(([v, l, h]) => `<a href="${h}" class="${v === who ? 'on' : ''}"${v === who ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</div>`;
// Every client, for "Search now": video clients by id, photo clients as "p:name". Also the ones the weekly
// search leaves out.
const crPhotoClients = async () => (await FC.DB.all('clients')).filter(c => !c.removed).sort((a, b) => a.name.localeCompare(b.name));
const crClientOptions = async (videos, cur) => {
  const p = await crPhotoClients(), o = (v, n) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`;
  return (videos.length ? `<optgroup label="Video clients">${videos.map(x => o(x.id, x.name)).join('')}</optgroup>` : '') + (p.length ? `<optgroup label="Photo clients">${p.map(x => o('p:' + x.name, x.name)).join('')}</optgroup>` : '');
};
// Photo and video clients side by side, so it shows where searching by credit pays off.
async function crCompare(days) {
  const P = await PP_WATCH.creditNumbers(days), V0 = await PP_VIDEO.numbers(days), n = x => x == null ? '' : (x || 0).toLocaleString();
  const rows = [['Photo clients, by hand', P.hand], ['Photo clients, by itself', P.self], ['Video clients', { runs: V0.runs.n, pages: V0.runs.read, found: V0.found, ...V0.by }]];
  return `<section class="card vs-card cr-both" id="crBoth"><h2>Photo and video clients side by side</h2><p>Photo clients count copies that show one of their photos. Video clients count pages that name, credit or embed them. Last ${days === 365 ? 'year' : days + ' days'}.</p><div class="vs-scroll"><table class="vs-tbl"><thead><tr><th></th><th>Searches</th><th>Pages read</th><th>Found</th><th>Stolen</th><th>Licensed</th><th>Removed</th><th>Pages read for each Stolen</th></tr></thead><tbody>${rows.map(([l, o]) => `<tr><th>${l}</th><td>${n(o.runs) || (o.runs === null ? 'Weekly' : '0')}</td><td>${n(o.pages)}</td><td>${n(o.found)}</td><td>${n(o.stolen)}</td><td>${n(o.licensed)}</td><td>${n(o.removed)}</td><td>${o.stolen && o.pages ? n(Math.round(o.pages / o.stolen)) : 'Not yet'}</td></tr>`).join('')}</tbody></table></div></section>`;
}
const CR = { cf: 'all', sort: 'pri', q: '', nq: '', ncl: '', nsort: 'new', usualEdit: false, barOff: false, how: false, allLog: false, cl: '', extra: '', when: PP_VIDEO.WHEN0, skip: [], solo: false };
const CRI = (() => {
  const s = (p, z = 16) => `<svg viewBox="0 0 16 16" width="${z}" height="${z}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  return {
    page: s('<path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.5 1.8V5h3M6 8h4.5M6 10.5h4.5"/>'),
    queue: s('<path d="M2.5 4h11M2.5 8h11M2.5 12h7"/><circle cx="13" cy="12" r="1.2"/>'),
    stop: s('<rect x="4" y="4" width="8" height="8" rx="1"/>'),
    play: s('<path d="M5 3.2v9.6L12.6 8z"/>'),
    ext: s('<path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 9.5V13a.5.5 0 0 1-.5.5h-8.5a.5.5 0 0 1-.5-.5V4.5a.5.5 0 0 1 .5-.5H7"/>'),
    x: s('<path d="M4 4l8 8M12 4l-8 8"/>', 14),
    plus: s('<path d="M8 3v10M3 8h10"/>'),
    edit: s('<path d="M10.5 2.5l3 3L6 13H3v-3z"/>'),
    look: s('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="7" cy="8" r="2.5"/><path d="m9 10 2 2"/>'),
    check: s('<path d="m3 8.5 3.2 3L13 4.5"/>'),
    bulb: s('<path d="M6 12.5h4M6.5 14.5h3M8 1.8a4.2 4.2 0 0 0-2.4 7.7c.5.4.9 1 .9 1.6v.4h3v-.4c0-.6.4-1.2.9-1.6A4.2 4.2 0 0 0 8 1.8z"/>'),
  };
})();
const crAgo = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; const d = Math.round(h / 24); return d === 1 ? 'Yesterday' : d + ' days ago'; };
const crWhen = iso => { const d = new Date(iso), t = new Date(), tm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); if (d.toDateString() === t.toDateString()) return 'Today ' + tm; if (d.toDateString() === new Date(t - 864e5).toDateString()) return 'Yesterday ' + tm; return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + tm; };
const crUnq = w => String(w).replace(/^"|"$/g, '');
const crChip = (w, own) => `<span class="cwc${own ? ' own' : ''}" title="${esc(crUnq(w))}">${esc(crUnq(w))}</span>`;
const crHost = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return String(u); } };
const crAvBig = name => kAv(name).replace('class="kav"', 'class="kav big"');

// A photo client's last search, in full: a click on "Last searched…" shows it.
function crRunCard(r) {
  if (!r) return '';
  const per = r.per || {}, lst = PP_WATCH.ENGINES.map(e => PP_WATCH.ENG_NAME[e] + ' listed ' + (per[e] || 0)).join(', ');
  const boxes = (a, b) => `<div class="cbox ok"><b class="num">${r.found || 0}</b><span>${a}</span></div><div class="cbox"><b class="num">${r.nomatch || 0}</b><span>${b}</span></div>`;
  const mins = Math.max(1, Math.round(((r.end || Date.now()) - r.start) / 60000));
  const note = r.why === 'robot' ? 'Google and Bing both asked for a robot check, so this stopped. Their text searches rest (an hour, longer if it happens again today). PageProof never tries to get past one.'
    : r.why === 'stopped' ? 'You stopped this search.' + (r.left ? ' ' + plural(r.left, 'page') + ' it had listed ' + (r.left === 1 ? 'is' : 'are') + ' read later, with the weekly searches.' : '')
    : r.why ? 'Something went wrong: ' + r.why + '.'
    : r.robotOne ? 'One search site asked for a robot check, so its text searches rest. The other carried on.' : '';
  const stopped = r.why === 'stopped';
  return `<section class="card crun done" id="creditLive" aria-label="Search finished">
    <div class="crl">${kRing2(1, 150, 12, stopped ? '■' : '✓', stopped ? 'Stopped' : 'Finished')}</div>
    <div class="crm">
      <span class="klive ok">${stopped ? 'Stopped' : 'Finished'} ${crAgo(r.end || Date.now())} · took about ${plural(mins, 'minute')}</span>
      <h2 class="crh">${crAvBig(r.client)}<span>Search for ${esc(r.client)} ${stopped ? 'stopped' : 'finished'}</span></h2>
      <div class="kchips cchips">${PP_WATCH.ENGINES.map(e => `<span class="kchip"><span class="keng ${e[0]}">${e[0].toUpperCase()}</span>${PP_WATCH.ENG_NAME[e]} listed ${per[e] || 0}</span>`).join('')}
        <span class="kchip pl">${r.wDone || 0} of ${r.words || 0} wordings</span>${r.both ? `<span class="kchip pl">${r.both} found by both (read once)</span>` : ''}<span class="kchip pl">${r.read || 0} of ${r.pages || 0} new pages read</span>${r.known ? `<span class="kchip pl">${r.known} already in Copies found</span>` : ''}${r.failed ? `<span class="kchip pl">${r.failed} would not open</span>` : ''}</div>
      ${note ? `<p class="kmuted">${esc(note)}</p>` : ''}
    </div>
    <div class="crr">${boxes('New copies found', 'Credit but no photo')}
      <div class="crb">${r.found ? `<a class="btn primary kbtn" href="#found?via=credit">${KI.copies}See the ${plural(r.found, 'copy', 'copies')}</a>` : ''}</div></div></section>`;
}
const crHow = () => `<section class="card chow" id="creditHow" aria-label="How it works"><div class="kh2">How it works</div>
  ${[[KC.blue, KI.search, 'Ask Google and Bing', 'for pages that print a credit, like "Photo: Harbor Times"'], [KC.purple, CRI.page, 'Read each page once', 'a page both of them list is read once, without your cookies'], [KC.green, KI.copies, 'Compare its pictures', 'with that client\'s photos. Finds heavy crops and edits a picture search misses']]
    .map(([c, i, b, t], k) => `<div class="chs"><span class="chn">${k + 1}</span>${kSq(c, i, 32)}<span class="kn1"><b>${b}</b><span>${t}</span></span></div>`).join('')}
  <p class="kfoot">Each wording is searched once a ${CR.slow ? 'month' : 'week'}, in your hours, alongside Keep searching.</p></section>`;

// One photo client's card: wordings, what they found. The same card on the weekly page and, from the
// side, on the Credit search page (side = true, with the ticks for the next search).
async function crCard(cl, cfg, S, side) {
  const W30 = PP_WATCH.wordStats(S, 30), W7 = PP_WATCH.wordStats(S, 7), usual = PP_WATCH.usualWords(cfg), ownN = ((cfg.clients[cl.name] || {}).words || []).length;
  const ws = PP_WATCH.wordsFor(cfg, cl.name), v = esc(cl.name), on = (cfg.clients[cl.name] || {}).on !== false, pre = cl.name + '\n', solo = '"' + cl.name + '"', nm = (await PP_WATCH.noPhoto()).filter(n => n.client === cl.name).length;
  const sum = Object.entries(W30).filter(([k]) => k.startsWith(pre)).reduce((a, [, o]) => ({ found: a.found + o.found, pages: a.pages + o.pages }), { found: 0, pages: 0 });
  const lastLog = w => S.log.slice().reverse().find(l => l.client === cl.name && l.words === w), tick = w => side ? `<input type="checkbox" data-act="creditskip" data-v="${esc(w)}" aria-label="Use ${esc(crUnq(w))} in the next search"${CR.skip.includes(w) ? '' : ' checked'}>` : '';
  return `<div class="cph">${crAvBig(cl.name)}<span class="kn1"><b>${v}</b><span>Photo client · ${cl.priority ? '★ Priority · ' : ''}${(cl.photos || 0).toLocaleString()} photos</span></span><span class="sp"></span>
      <label class="switch" title="Searched by itself every week"><input type="checkbox" data-act="creditcl" data-v="${v}" aria-label="Search credits for ${v} every week" ${on ? 'checked' : ''}><span></span></label><span class="wswl">${on ? 'Weekly' : 'Off'}</span>
      <button class="kx" data-act="${side ? 'cscardx' : 'creditclose'}" title="Close" aria-label="Close">${CRI.x}</button></div>
    <div class="kh2">Credit wordings <span class="kfaint">${ws.length} of 8${ownN ? '' : ' · the usual ones'}${side ? ' · ticked ones are searched' : ''}</span></div>
    ${ws.map(w => { const l = lastLog(w), st = W7[pre + w], f = st ? st.found : 0;
      return `<div class="cpw">${tick(w)}<span class="kn1"><b>${esc(crUnq(w))}</b><span>${l ? `Last search: Google ${(l.per || {}).google || 0} · Bing ${(l.per || {}).bing || 0} · ` + (f ? `<span class="okc">${plural(f, 'copy', 'copies')} found this week</span>` : 'no copies this week') : 'Not searched yet'}</span></span>
        <button class="kx" data-act="creditdelw" data-v="${v}" data-w="${esc(w)}" title="Remove this wording" aria-label="Remove ${esc(crUnq(w))}"${ws.length < 2 ? ' disabled' : ''}>${CRI.x}</button></div>`; }).join('')}
    ${side && !ws.includes(solo) ? `<label class="cpw"><input type="checkbox" data-act="creditsolo"${CR.solo ? ' checked' : ''}><span class="kn1"><b>${v}</b><span>Just the name. Finds more pages, and many that only mention them</span></span></label>` : ''}
    ${ws.length < 8 ? `<div class="cpadd"><input id="creditNewW" data-v="${v}" placeholder="Add a wording, for example Harbus/Harbor Times" aria-label="Add a wording" maxlength="80"><button class="btn kbtn" data-act="creditaddw" data-v="${v}">${CRI.plus}Add</button></div>` : '<p class="kmuted">8 wordings is the most a client can have. Remove one to add another.</p>'}
    <div class="cptip">${CRI.bulb}<span>Copy the credit exactly as it is printed under the client's photos on a news site. An @handle works too. Quotes are added for you.${ownN ? ` <a data-act="creditusual3" data-v="${v}" href="#credit" role="button">Use the usual ${usual.length} again</a>` : ''}</span></div>
    <div class="kh2">What it found for this client <span class="kfaint">last 30 days</span></div>
    <div class="cpbox"><div class="cbox ok"><b class="num">${sum.found}</b><span>Copies found</span></div><div class="cbox"><b class="num">${nm}</b><span>Credit but no photo</span></div><div class="cbox"><b class="num">${sum.pages}</b><span>Pages read</span></div></div>
    <div class="cpfoot"><button class="btn primary kbtn" data-act="${side ? 'cssearch' : 'creditnow'}" data-v="${v}">${CRI.play}Search now</button><a class="btn kbtn" href="#found?via=credit">${KI.copies}See the copies</a>${side ? '<a class="btn kbtn" href="#credit?tab=clients">Weekly searches</a>' : ''}</div>`;
}

V.credit = async () => {
  await ppHowLoad();
  const TAB = state.creditTab = routeArg('tab') === 'stats' ? 'stats' : 'clients';
  const [cfg, S] = [await PP_WATCH.creditCfg(), await PP_WATCH.creditState()];
  const clients = (await FC.DB.all('clients')).filter(c => c.searching !== false && !c.removed).sort((a, b) => (b.priority ? 1 : 0) - (a.priority ? 1 : 0) || a.name.localeCompare(b.name));
  // 4.127: Credit search uses Google and Bing TEXT searches, which rest on their own (FC.textResting).
  const R = {}, RW = {}, RS = await api.storage.local.get(['fcRestWhy', 'fcRestAt']).catch(() => ({}));
  for (const e of PP_WATCH.ENGINES) { R[e] = await FC.textResting(e); RW[e] = (await FC.textRestWords(e)) || (R[e] ? FC.restWords(e, R[e], RS) : ''); }
  const away = !!(await api.storage.local.get('fcPauseAway')).fcPauseAway;
  const slow = CR.slow = cfg.on && PP_WATCH.creditSlow(cfg, S);
  const isOn = cl => (cfg.clients[cl.name] || {}).on !== false, ownOf = cl => ((cfg.clients[cl.name] || {}).words || []).length;
  const onCount = clients.filter(isOn).length, ownCount = clients.filter(ownOf).length;
  const usual = PP_WATCH.usualWords(cfg);
  const W30 = PP_WATCH.wordStats(S, 30), W7 = PP_WATCH.wordStats(S, 7);
  const openName = TAB === 'clients' ? routeArg('client') : '';
  const openCl = openName ? clients.find(c => c.name === openName) : null;

  // ---- the tab line: tabs, then On, How it works, See what it found
  const ctl = `<div class="rvn-ctl kctl"><button class="btn kbtn" data-act="vsback">‹ Back to the results</button><h2 class="cs-h2">${TAB === 'stats' ? 'Is it working?' : 'Weekly searches'}</h2><span class="sp"></span>${TAB === 'stats' ? crHalf('photo') : `<label class="ksearch cs-wkq">${KI.search}<input type="search" id="creditQ" placeholder="Find a client" aria-label="Find a client" value="${esc(CR.q)}"></label>`}
    </div>`;
  // Photo and video clients on one page, each with its own switch (Ben, 2026-12-31)
  const vids = TAB === 'clients' ? (await PP_VIDEO.clients()).slice().sort((a, b) => a.name.localeCompare(b.name)) : [], vOn = vids.filter(c => c.every && c.every !== 'off').length;   // 2026-12-02 (Ben): How it works and See what it found are on the page itself

  // ---- info bar: why the weekly searches are waiting
  let bar = '';
  try {
    const q = await FC.quietOK();
    if (!q.ok && (cfg.on || vOn) && !CR.barOff) {
      const [b, t, btn] = q.why === 'paused' ? ['Keep searching is paused, so the weekly searches wait', (away ? 'They carry on once you step away for 5 minutes.' : 'They carry on when you press Resume.') + ' Search now still works any time.', 'Keep searching']
        : q.why === 'nonet' ? ['The internet is down, so the weekly searches wait', 'They carry on by themselves when the internet is back.', 'Keep searching']
        : q.why === 'hours' ? ['Outside your hours, so the weekly searches wait until your hours start', 'Search now still works any time. Credit search runs alongside Keep searching, in its hours.', 'Change hours']
        : ['Keep searching is off, so the weekly searches do not run', 'Credit search runs alongside Keep searching. Turn it on to use it. Search now still works any time.', 'Keep searching'];
      bar = `<div class="kbar info" id="creditBar" role="status">${kSq(KC.blue, KI.clock, 28)}<div><b>${b}</b><span>${t}</span></div><span class="sp"></span><a class="btn kbtn" href="#keep${q.why === 'hours' ? '?tab=settings' : ''}">${KI.clock}${btn}</a><button class="kx" data-act="creditbarx" title="Close" aria-label="Close">${CRI.x}</button></div>`;
    }
  } catch (e) { /* no note */ }
  // Once a month after 4 weeks without a copy (improvement pick 11), and the way back.
  if (slow) bar += `<div class="kbar warn" id="creditSlow" role="status">${kSq(KC.amber, KI.cal, 28)}<div><b>Credit search found no copies in the last 4 weeks, so it now runs once a month</b><span>The time goes to photo searches instead. The first copy it finds puts it back to once a week. Search now still works any time.</span></div><span class="sp"></span><button class="btn kbtn" data-act="creditweekly">Keep it weekly</button><button class="btn kbtn" data-act="creditoff">Turn it off</button></div>`;

  let body = '', panel = '';
  const wkPages = Object.values(W7).reduce((a, o) => a + o.pages, 0);
  if (TAB === 'stats') {
    const tiles = `<div class="ktiles2" id="creditTiles">${[[KC.green, KI.copies, (S.found || 0).toLocaleString(), 'Copies found by a credit', '<a href="#found?via=credit">See them in All copies ›</a>'], [KC.blue, CRI.page, (S.pages || 0).toLocaleString(), 'Credited pages read', wkPages.toLocaleString() + ' this week'],
      [KC.amber, CRI.queue, S.queue.length.toLocaleString(), 'Pages waiting to be read', S.queue.length ? 'Read one at a time, alongside Keep searching' : 'Nothing waiting'], [KC.purple, KI.acct, onCount + ' of ' + clients.length, 'Clients searched every week', `${clients.length - onCount} off · ${ownCount} with their own wordings`]]
      .map(([c, i, b, l, s]) => `<div class="card kt2">${kSq(c, i, 40)}<span><b class="num">${b}</b><span class="l">${l}</span><span class="s">${s}</span></span></div>`).join('')}</div>`;
    const bestRows = Object.entries(W30).map(([k, o]) => ({ client: k.split('\n')[0], words: k.split('\n')[1] || '', ...o })).sort((a, b) => b.found - a.found || b.pages - a.pages).slice(0, 5);
    const mx = Math.max(1, ...bestRows.map(b => b.found));
    const best = `<section class="card cbest" id="creditBest" aria-label="Wordings that find copies"><div class="kh2">Wordings that find copies <span class="kfaint">last 30 days</span></div>
      ${bestRows.length ? bestRows.map(b => `<div class="cbr">${crChip(b.words, 1)}<span class="kfaint cbc">${esc(b.client)}</span><span class="cbar"><i style="width:${Math.round(b.found / mx * 100)}%"></i></span><b class="num">${b.found}</b><span class="kfaint num">${plural(b.pages, 'page')}</span></div>`).join('') + '<p class="kfoot">A wording that finds nothing for a month could be changed or switched off.</p>'
        : '<p class="kmuted">This fills in as credited pages are read: which wordings lead to copies, and which find nothing.</p>'}</section>`;
    body = `<div class="vs"><div class="vs-bar1">${kSeg('How far back', 'creditdays', [['30', '30 days'], ['90', '90 days'], ['365', '1 year']], String(VS.days))}</div>${await crCompare(VS.days)}</div>${tiles}${best}`;
  } else {
    // Search sites: a light each, and when the next weekly search is due
    const site = e => {
      const rest = (R[e] || 0) > Date.now();
      return `<div class="ksr"><span class="keng big ${e[0]}">${e[0].toUpperCase()}</span><span class="kn1"><b>${PP_WATCH.ENG_NAME[e]}</b><span>${rest ? RW[e] : 'Text search for the credit wordings'}</span></span><span class="cst ${rest ? 'warn' : 'ok'}">${rest ? 'Rests until ' + kClock(R[e]) : 'Working'}</span></div>`;
    };
    let next = 'Off';
    if (cfg.on) { let q = { ok: true }; try { q = await FC.quietOK(); } catch (e) { /* assume fine */ }
      next = !q.ok ? (q.why === 'hours' ? 'When your hours start' : q.why === 'nonet' ? 'When the internet is back' : q.why === 'paused' ? (away ? 'When you step away' : 'When you press Resume') : 'Keep searching is off') : S.queue.length ? 'After the waiting pages' : kClock(Math.max(Date.now(), (S.lastSearch || 0) + cfg.every * 60000)); }
    const sites = `<section class="card csites" id="creditSites" aria-label="Search sites"><div class="kh2">Search sites</div>${PP_WATCH.ENGINES.map(site).join('')}
      <div class="ksr">${kSq(KC.grey, KI.clock)}<span class="kn1"><b>Next ${slow ? 'monthly' : 'weekly'} search</b><span>One wording at most every ${cfg.every} min, in your hours</span></span><span class="cst plain" id="creditNext">${esc(next)}</span></div>
      <p class="kfoot">PageProof never tries to get past a robot check. That site rests and the other carries on.</p></section>`;
    const logAll = S.log.slice().reverse(), week = logAll.filter(l => Date.now() - Date.parse(l.at) < 7 * 864e5).length, last = logAll.slice(0, CR.allLog ? 60 : 7);
    const lastC = `<section class="card clast" id="creditLast" aria-label="Last searches"><div class="kh2">Last searches <span class="kfaint">${week} this week</span>${logAll.length > 7 ? `<a data-act="creditalllog" href="#credit" role="button">${CR.allLog ? 'Show fewer ›' : 'All of them ›'}</a>` : ''}</div>
      ${last.length ? `<div class="clh"><span>When</span><span>Client</span><span>Wording</span><span class="r">Google</span><span class="r">Bing</span><span class="r">By both</span><span class="r">New to read</span></div>
      ${last.map(l => `<div class="clr"><span class="kfaint num">${esc(crWhen(l.at))}</span><span class="cname">${kAv(l.client)}<b>${esc(l.client)}</b></span><span class="cw1">${crChip(l.words, 1)}</span><span class="r num">${(l.per || {}).google || 0}</span><span class="r num">${(l.per || {}).bing || 0}</span><span class="r num kfaint">${l.both || 0}</span><span class="r">${l.added ? `<span class="ktag acc">${l.added} new</span>` : '<span class="ktag">Nothing new</span>'}</span></div>`).join('')}`
        : '<div class="kempty"><div><b>No searches yet</b><span>Press Search now next to a client, or leave it on: it runs within about 15 minutes alongside Keep searching.</span></div><a class="btn kbtn" href="#credit?tab=clients">Open Clients</a></div>'}</section>`;
    const howC = ppHow('credit', 'How it works', ppHowLine(['Ask Google and Bing for credited pages', 'Read each page once', 'Compare its pictures']), crHow());
    const words = cl => PP_WATCH.wordsFor(cfg, cl.name);
    const lastAt = cl => Math.max(0, ...words(cl).map(w => S.done[cl.name + '\n' + w] || 0));
    const foundOf = cl => Object.entries(W30).filter(([k]) => k.startsWith(cl.name + '\n')).reduce((a, [, o]) => a + o.found, 0);
    const cf = ['all', 'on', 'off', 'own'].includes(CR.cf) ? CR.cf : 'all';
    let list = clients.filter(cl => cf === 'all' || (cf === 'on' ? isOn(cl) : cf === 'off' ? !isOn(cl) : ownOf(cl)));
    if (CR.sort === 'name') list = list.slice().sort((a, b) => a.name.localeCompare(b.name));
    else if (CR.sort === 'old') list = list.slice().sort((a, b) => lastAt(a) - lastAt(b));
    else if (CR.sort === 'found') list = list.slice().sort((a, b) => foundOf(b) - foundOf(a));
    const cmd = `<div class="ccmd">${kSeg('Which clients', 'creditcf', [['all', 'All <span>' + clients.length + '</span>'], ['on', 'On <span>' + onCount + '</span>'], ['off', 'Off <span>' + (clients.length - onCount) + '</span>'], ['own', 'Own wordings <span>' + ownCount + '</span>']], cf)}
      <span class="sp"></span><label class="ksort"><span class="kfaint">Sort</span><select data-act="creditsort" aria-label="Sort clients">${[['pri', 'Priority, then A to Z'], ['name', 'Name A to Z'], ['old', 'Searched longest ago'], ['found', 'Most copies found']].map(([v, l]) => `<option value="${v}" ${CR.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <button class="btn kbtn" data-act="creditusualedit" aria-expanded="${CR.usualEdit}">${CRI.edit}Change the usual wordings</button></div>`;
    const std = usual.join('|') === PP_WATCH.DEFAULT_WORDS.join('|');
    const usualBox = CR.usualEdit
      ? `<section class="card cuedit" id="creditUsual" aria-label="The usual wordings"><div class="kh2">The usual wordings <span class="kfaint">${usual.length} of 8 · for every client without their own</span></div>
        <div class="cuw">${usual.map((w, i) => `<span class="cwc own ed"><span>${esc(crUnq(w))}</span><button class="kx" data-act="creditusualdel" data-v="${i}" title="Remove this wording" aria-label="Remove ${esc(crUnq(w))}">${CRI.x}</button></span>`).join('')}</div>
        <div class="cpadd"><input id="creditUsualNew" placeholder="Add a wording, for example Photo courtesy of {name}" aria-label="Add a usual wording" maxlength="80"><button class="btn kbtn" data-act="creditusualadd">${CRI.plus}Add</button></div>
        <div class="cptip">${CRI.bulb}<span>Write <b>{name}</b> where the client's name goes. Quotes are added for you, so the words stay together.</span></div>
        <div class="row" style="gap:10px">${std ? '' : '<button class="btn kbtn" data-act="creditusualreset">Back to the standard 3</button>'}<span class="sp"></span><button class="btn primary kbtn" data-act="creditusualedit">Done</button></div></section>`
      : `<div class="cusual" id="creditUsual">${KI.info}<span>Clients without their own wordings use the <b>usual ${usual.length}</b>: ${usual.map(w => crChip(w)).join(' ')} <span class="kfaint">{name} becomes the client's name.</span></span></div>`;
    const row = cl => { const on = isOn(cl), own = ownOf(cl), la = lastAt(cl), sel = openCl && openCl.name === cl.name, v = esc(cl.name);
      return `<div class="ccr${on ? '' : ' off'}${sel ? ' sel' : ''}" data-name="${esc(cl.name.toLowerCase())}">
        <button class="cname cbt" data-act="creditopen" data-v="${v}" title="Open ${v}'s wordings">${kAv(cl.name)}<b>${v}</b>${cl.priority ? `<span class="cpri" title="Priority client">${KI.star}</span>` : ''}</button>
        <button class="cwords cbt" data-act="creditopen" data-v="${v}" tabindex="-1" aria-hidden="true">${own ? words(cl).map(w => crChip(w, 1)).join('') : ''}</button>
        <span class="kfaint num">${on ? (la ? esc(crAgo(la)) : '<span title="Not searched yet">—</span>') : 'Off'}</span>
        <span><label class="switch"><input type="checkbox" data-act="creditcl" data-v="${v}" aria-label="Search credits for ${v}" ${on ? 'checked' : ''}><span></span></label></span>
        <span><button class="btn kbtn" data-act="creditnow" data-v="${v}">${CRI.play}Search now</button></span>
        <button class="cchev cbt" data-act="creditopen" data-v="${v}" aria-label="Open ${v}">${KI.chev}</button></div>`; };
    const vrow = c => { const on = c.every && c.every !== 'off', v = esc(c.id), la = c.last || c.lastTry;
      return `<div class="ccr${on ? '' : ' off'}" data-name="${esc(c.name.toLowerCase())}">
        <button class="cname cbt" data-act="cswkcard" data-v="${v}" title="Open ${esc(c.name)}'s client card">${kAv(c.name)}<b>${esc(c.name)}</b></button>
        <span>${on ? `<select data-act="cswkhow" data-v="${v}" aria-label="How often ${esc(c.name)} is searched">${[['week', 'Every week'], ['three', 'Every 3 days']].map(([k, l]) => `<option value="${k}"${c.every === k ? ' selected' : ''}>${l}</option>`).join('')}</select>` : ''}</span>
        <span class="kfaint num">${la ? esc(crAgo(la)) : 'Not yet'}</span>
        <span><label class="switch"><input type="checkbox" data-act="cswk" data-v="${v}" aria-label="Search ${esc(c.name)} every week" ${on ? 'checked' : ''}><span></span></label></span>
        <span><button class="btn kbtn" data-act="cswknow" data-v="${v}">${CRI.play}Search now</button></span>
        <button class="cchev cbt" data-act="cswkcard" data-v="${v}" aria-label="Open ${esc(c.name)}">${KI.chev}</button></div>`; };
    const all = (kind, on, n) => !n ? '' : `${on < n ? `<button class="btn kbtn" data-act="cswkall" data-v="${kind}|1">Turn all on</button>` : ''}${on ? `<button class="btn kbtn" data-act="cswkall" data-v="${kind}|">Turn all off</button>` : ''}`;
    const vbox = `<div class="cs-wkh" id="wkVideo"><h3>Video clients</h3><span class="vs-m">${vids.length ? `${vOn} of ${vids.length} on` : 'None yet'}</span><span class="sp"></span>${all('video', vOn, vids.length)}<button class="btn kbtn" data-act="csnew">${CRI.plus}Add a video client</button></div>
      ${vids.length ? `<section class="card cclist" id="weekVideo" aria-label="Video clients"><div class="cch"><span>Client</span><span>How often</span><span>Last searched</span><span>On</span><span></span><span></span></div>${vids.map(vrow).join('')}</section>` : ''}
      <div class="cs-wkh" id="wkPhoto"><h3>Photo clients</h3><span class="vs-m">${cfg.on ? `${onCount} of ${clients.length} on, searched once a ${slow ? 'month' : 'week'}` : 'All paused'}</span><span class="sp"></span>${cfg.on && onCount < clients.length ? all('photo', 0, clients.length) : ''}<div class="konoff" title="Searches the photo clients that are on, by itself"><span class="vs-m">Search photo clients</span>${kSwitch('data-act="crediton"', cfg.on, 'Weekly searches of photo clients on')}</div></div>`;
    body = `${vbox}${cmd}${usualBox}<section class="card cclist" id="creditClients" aria-label="Clients"><div class="cch"><span>Client</span><span>Credit wordings</span><span>Last searched</span><span>On</span><span></span><span></span></div>
      ${list.map(row).join('') || `<p class="kmuted" style="padding:18px 0">${clients.length ? 'No clients match.' : 'No clients are being searched yet.'}</p>`}<p class="kmuted" id="creditNoMatch" style="padding:18px 0" hidden>No client matches that name.</p></section><div class="kgrid now2 cr-low"><div class="kstack">${lastC}</div><div class="kstack">${sites}${howC}</div></div>`;
    if (openCl) {
      panel = `<aside class="cpanel" id="creditPanel" aria-label="${esc(openCl.name)}">${await crCard(openCl, cfg, S)}</aside>`;
    }
  }
  document.body.classList.toggle('cpopen', !!panel);
  return head('Copies found', 'Credit search', '') + `<div class="rvn kpn crn${panel ? ' withpanel' : ''}" data-tab="${TAB}">${ctl}${TAB === 'clients' ? bar : ''}${body}</div>${panel}${TAB === 'clients' ? csNewForm() : ''}`;
};
// Everything else about Credit search is on the one page (ui/pp-creditpage.js).
V.credit.guard = () => CREDIT_TABS.includes(routeArg('tab')) ? '' : 'video';
// Find boxes filter the rows in place (no redraw, so the cursor stays put); Enter adds a wording.
V.credit.after = () => {
  const wire = (id, key, rows) => {
    const i = document.getElementById(id); if (!i) return;
    const run = () => { const q = i.value.trim().toLowerCase(); CR[key] = i.value; let n = 0; for (const r of document.querySelectorAll(rows)) { const hit = !q || (r.dataset.name || '').includes(q); r.hidden = !hit; if (hit) n++; }
      const none = document.getElementById('creditNoMatch'); if (none) none.hidden = !(q && !n); };
    i.addEventListener('input', run); run();
  };
  wire('creditQ', 'q', '.cclist .ccr');
  csNewAfter(); crEnter('creditNewW', 'creditaddw'); crEnter('creditUsualNew', 'creditusualadd');
  if (state.shown === 'credit' && !document.getElementById('creditPanel')) document.body.classList.remove('cpopen');
};
const crEnter = (id, act) => { const i = document.getElementById(id); if (i) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ACTS[act](i.dataset.v || '', i); } }); };
const crGo = (tab, client) => { history.replaceState(null, '', '#credit?tab=' + tab + (client ? '&client=' + encodeURIComponent(client) : '')); render(true); };
const crSetWords = async (name, list) => {
  const c = await PP_WATCH.creditCfg();
  const usual = PP_WATCH.usualWords(c).map(x => x.replace(/\{name\}/g, name));
  const words = [...new Set(list)].slice(0, 8);
  c.clients[name] = { ...(c.clients[name] || {}), words: words.join('\n') === usual.join('\n') ? [] : words };
  await PP_WATCH.setCreditCfg(c);
};
Object.assign(ACTS, {
  creditbarx: () => { CR.barOff = true; render(true); },
  creditalllog: () => { CR.allLog = !CR.allLog; render(true); },
  crediton: async (v, el) => { const c = await PP_WATCH.creditCfg(); c.on = !!el.checked; await PP_WATCH.setCreditCfg(c); toast(c.on ? 'Credit search is on.' : 'Credit search is off.'); render(true); },
  creditweekly: async () => { const c = await PP_WATCH.creditCfg(); c.weekly = true; await PP_WATCH.setCreditCfg(c); toast('Credit search stays once a week.'); render(true); },
  creditoff: async () => {
    const c = await PP_WATCH.creditCfg(); c.on = false; await PP_WATCH.setCreditCfg(c);
    toast('Credit search is off.', async () => { const b = await PP_WATCH.creditCfg(); b.on = true; await PP_WATCH.setCreditCfg(b); render(true); }); render(true);
  },
  creditcl: async (v, el) => { const c = await PP_WATCH.creditCfg(); c.clients[v] = { ...(c.clients[v] || {}), on: !!el.checked }; await PP_WATCH.setCreditCfg(c); render(true); },
  // ---- the weekly searches page: video clients, and all of a kind at once
  cswk: async (v, el) => { const on = el.checked; await PP_VIDEO.edit(v, c => { c.every = on ? 'week' : 'off'; c.everyAt = Date.now(); }); render(true); },
  cswkhow: async (v, el) => { const e = el.value; await PP_VIDEO.edit(v, c => { c.every = e; c.everyAt = Date.now(); }); render(true); },
  cswkall: async v => {
    const [kind, on] = v.split('|'); let back;
    if (kind === 'video') {
      const l = (await PP_VIDEO.clients()).map(c => [c.id, c.every || 'off', c.everyAt]); for (const [id, was] of l) if (!on || was === 'off') await PP_VIDEO.edit(id, c => { c.every = on ? 'week' : 'off'; c.everyAt = Date.now(); });
      back = async () => { for (const [id, e, at] of l) await PP_VIDEO.edit(id, c => { c.every = e; c.everyAt = at; }); };
    } else {
      const c = await PP_WATCH.creditCfg(), names = (await FC.DB.all('clients')).filter(x => x.searching !== false && !x.removed).map(x => x.name), was = names.map(n => [n, (c.clients[n] || {}).on]);
      for (const n of names) c.clients[n] = { ...(c.clients[n] || {}), on: !!on }; await PP_WATCH.setCreditCfg(c);
      back = async () => { const b = await PP_WATCH.creditCfg(); for (const [n, o] of was) b.clients[n] = { ...(b.clients[n] || {}), on: o }; await PP_WATCH.setCreditCfg(b); };
    }
    toast(`All ${kind} clients are ${on ? 'on' : 'off'}.`, async () => { await back(); render(true); }); render(true);
  },
  cswkcard: v => { VS.cl = v; VS.all = false; VS.card = VS.cardNew = true; VS.cardY = 0; location.hash = '#credit'; },
  cswknow: async v => { VS.cl = v; location.hash = '#credit'; await ACTS.cssearch(); },
  creditcf: v => { CR.cf = v; render(true); },
  creditsort: (v, el) => { CR.sort = el.value; render(true); },
  creditopen: v => crGo('clients', routeArg('client') === v ? '' : v),
  creditclose: () => crGo('clients'),
  creditaddw: async v => {
    const i = document.getElementById('creditNewW'), w = PP_WATCH.quoteWord(i && i.value);
    if (!w) { if (i) i.focus(); return; }
    const have = PP_WATCH.wordsFor(await PP_WATCH.creditCfg(), v);
    if (have.some(x => x.toLowerCase() === w.toLowerCase())) { toast('That wording is already on the list.'); return; }
    if (have.length >= 8) { toast('8 wordings is the most a client can have.'); return; }
    await crSetWords(v, [...have, w]); toast('Added ' + w + ' for ' + v + '.'); await render(true);
    const n = document.getElementById('creditNewW'); if (n) n.focus();
  },
  creditdelw: async (v, el) => {
    const have = PP_WATCH.wordsFor(await PP_WATCH.creditCfg(), v), left = have.filter(x => x !== el.dataset.w);
    if (!left.length) { toast('A client needs at least one wording. Switch the client off instead.'); return; }
    await crSetWords(v, left); toast('Removed ' + el.dataset.w + '.'); render(true);
  },
  creditusual3: async v => { const c = await PP_WATCH.creditCfg(); c.clients[v] = { ...(c.clients[v] || {}), words: [] }; await PP_WATCH.setCreditCfg(c); toast(v + ' uses the usual wordings again.'); render(true); },
  creditusualedit: () => { CR.usualEdit = !CR.usualEdit; render(true); },
  creditusualadd: async () => {
    const i = document.getElementById('creditUsualNew'), w = PP_WATCH.quoteWord(i && i.value);
    if (!w) { if (i) i.focus(); return; }
    const c = await PP_WATCH.creditCfg(), have = PP_WATCH.usualWords(c).slice();
    if (have.some(x => x.toLowerCase() === w.toLowerCase())) { toast('That wording is already on the list.'); return; }
    if (have.length >= 8) { toast('8 usual wordings is the most.'); return; }
    c.usual = [...have, w]; await PP_WATCH.setCreditCfg(c); toast('Added ' + w + ' for every client without their own wordings.'); await render(true);
    const n = document.getElementById('creditUsualNew'); if (n) n.focus();
  },
  creditusualdel: async v => {
    const c = await PP_WATCH.creditCfg(), have = PP_WATCH.usualWords(c).slice();
    if (have.length < 2) { toast('Keep at least one usual wording.'); return; }
    have.splice(+v, 1);
    c.usual = have.join('|') === PP_WATCH.DEFAULT_WORDS.join('|') ? [] : have; await PP_WATCH.setCreditCfg(c); render(true);
  },
  creditusualreset: async () => { const c = await PP_WATCH.creditCfg(); c.usual = []; await PP_WATCH.setCreditCfg(c); toast('Back to the standard 3 wordings.'); render(true); },
  creditdays: v => { VS.days = +v; render(true); },
  creditskip: (v, el) => { CR.skip = CR.skip.filter(x => x !== v); if (!el.checked) CR.skip.push(v); render(true); },
  creditsolo: (v, el) => { CR.solo = !!el.checked; render(true); },
  creditgo: async () => {
    const words = PP_WATCH.wordsFor(await PP_WATCH.creditCfg(), CR.cl).filter(w => !CR.skip.includes(w)), solo = '"' + CR.cl + '"';
    if (CR.solo && !words.includes(solo)) words.push(solo);
    if (words.length) await ACTS.creditnow(CR.cl, null, { words, extra: PP_VIDEO.cleanExtra(CR.extra), when: CR.when });
  },
  creditnow: async (v, el, o) => {
    if (await PP_WATCH.runActive() || (PP_WATCH.live() && !PP_WATCH.live().end)) { toast('A credit search is already running.'); return; }
    CR.cl = v; VS.cl = 'p:' + v; const p = PP_WATCH.creditRun(v, null, o || { when: VS.when });
    setTimeout(() => { if (state.shown === 'video') render(true); else location.hash = '#credit'; }, 150);
    await p; if (state.shown === 'video') render(true);
  },
  creditstop: async (v, el) => { el.disabled = true; await PP_WATCH.creditStop(); toast('Stopping after the page in hand. Pages not read yet are read later.'); },
  // Look closer: the pictures on that page, opened in Inspect a photo (read without your cookies).
  creditlook: async (v, el) => {
    el.disabled = true;
    try {
      toast('Getting the pictures on that page…');
      const r = await Promise.race([fetch(v, { credentials: 'omit', redirect: 'follow' }), new Promise((_, no) => setTimeout(() => no(new Error('late')), 15000))]);
      if (!r.ok) throw new Error('answered ' + r.status);
      const items = FC_RULES.pagePics(await r.text(), v).map(p => ({ src: p.img, alt: '' }));
      if (!items.length) { toast('No pictures could be read from that page. Use Open page to look yourself.'); return; }
      const id = 'insp-' + Date.now();
      await PP_DB.put({ id, time: new Date().toISOString(), mode: 'all', page: v, title: el.dataset.t || '', items });
      window.open(api.runtime.getURL('inspect.html?id=' + id), '_blank');
    } catch (e) { toast('That page would not open from here. Use Open page instead.'); }
    finally { el.disabled = false; }
  },
});
