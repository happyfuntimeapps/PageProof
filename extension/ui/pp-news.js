// Copies found › Breaking News (Ben's picks, 2026-12-02). Tabs: the day (yesterday by default),
// Clients, Portal rows, Past days and Stats. The searching is PP_NEWS in pp-news.js.
const BN_TABS = ['day', 'clients', 'rows', 'past', 'stats'];
const BNS = { rowsShow: 'ready', clientQ: '', month: '', how: false, pick: null, range: null };
const BNI = (() => {
  const s = (p, z = 16) => `<svg viewBox="0 0 16 16" width="${z}" height="${z}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  return {
    news: s('<rect x="1.8" y="2.5" width="12.4" height="11" rx="1"/><path d="M4.5 5.5h4v3h-4zM10.5 5.5h1.5M10.5 8h1.5M4.5 11h7.5"/>'),
    cal: s('<rect x="2" y="3" width="12" height="11" rx="1"/><path d="M2 6.5h12M5 1.5v3M11 1.5v3"/>'),
    down: s('<path d="M8 2v8M4.5 7 8 10.5 11.5 7M2.5 13.5h11"/>'),
    copy: s('<rect x="2" y="4.5" width="8" height="9" rx="1"/><path d="M5 4.5V3a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-3"/>', 14),
    play: s('<path d="M5 3.2v9.6L12.6 8z"/>'),
    stop: s('<rect x="4" y="4" width="8" height="8" rx="1"/>'),
    x: s('<path d="M4 4l8 8M12 4l-8 8"/>', 14),
    plus: s('<path d="M8 3v10M3 8h10"/>'),
    check: s('<path d="m3 8.5 3.2 3L13 4.5"/>'),
    ext: s('<path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 9.5V13a.5.5 0 0 1-.5.5h-8.5a.5.5 0 0 1-.5-.5V4.5a.5.5 0 0 1 .5-.5H7"/>', 14),
    fill: s('<path d="M2.5 3.5h11v9h-11z"/><path d="M5 6.5h6M5 9.5h3.5"/><path d="m10.5 9.5 1.2 1.2 2.3-2.4"/>'),
    file: s('<path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.5 1.8V5h3"/>'),
  };
})();
const bnLong = day => PP_NEWS.dayOf(day).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
const bnShort = day => PP_NEWS.dayOf(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const bnDayName = day => day === PP_NEWS.yesterday() ? 'Yesterday' : day === PP_NEWS.dayStr(new Date()) ? 'Today' : bnShort(day);
const bnGo = (tab, extra = {}) => {
  const a = []; if (tab && tab !== 'day') a.push('tab=' + tab);
  for (const [k, v] of Object.entries(extra)) if (v) a.push(k + '=' + encodeURIComponent(v));
  history.replaceState(null, '', '#bn' + (a.length ? '?' + a.join('&') : '')); render(true);
};
const BN_TAG = { new: ['new', 'New Image Found'], pool: ['pool', 'New Image-Pool'], rec: ['rec', 'Recycled Registered'], recn: ['rec', 'Recycled Not Registered'], none: ['none', 'No Image Found'] };
const bnTag = s => `<span class="bntag ${BN_TAG[s][0]}">${BN_TAG[s][1]}</span>`;
const bnHost = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const bnPic = (src, cls = '') => `<img class="${cls}" src="${safeUrl(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
// An article's statuses, as its portal row will have them.
const bnArtStat = a => [...new Set(a.pics.filter(p => p.status !== 'no').map(p => p.status === 'rec' ? (p.hint && p.hint.reg === false ? 'recn' : 'rec') : p.status))];
// What the person already did on the portal side (the fill box writes it while the portal is open).
async function bnMergeFill() {
  const f = (await api.storage.local.get('bnFillDone').catch(() => ({}))).bnFillDone;
  if (!f || !Object.keys(f).length) return;
  for (const [k, v] of Object.entries(f)) { const [day, ...rest] = k.split('#'); await PP_NEWS.markEntered(day, rest.join('#'), v !== 0); }
  await api.storage.local.remove('bnFillDone');
}

// ---------------------------------------------------------------- the live card
function bnRunCard(r) {
  if (!r) return '';
  const done = !!r.end;
  if (!done) {
    // 2026-12-28: articles are read between the Google searches, so the searches are the progress.
    const f = r.gTotal ? Math.min(0.99, r.gDone / r.gTotal) : 0;
    // About 67 seconds a search (the 45 to 90 seconds between them), from this run once 3 are done.
    const each = r.gDone >= 3 ? (Date.now() - r.start) / r.gDone : 67000, leftMin = Math.max(1, Math.round((r.gTotal - r.gDone) * each / 60000)), nd = (r.days || []).length;
    const pct = Math.max(3, Math.round(f * 100));
    return `<section class="card bnrun" id="bnLive" aria-label="Searching now"><div class="bnring">${kRing2(f, 96, 9, pct + '%', pct + '% done')}</div>
      <div class="bnrm"><span class="klive"><span class="kpulse2"></span>${r.stop ? 'Stopping…' : 'Searching now'}${r.by === 'auto' ? ' · started by itself' : ''}</span>
        <h2>${r.range && r.range.n > 1 ? (r.range.k > 1 ? `Days ${r.range.i} to ${r.range.i + r.range.k - 1} of ${r.range.n}: ` : `Day ${r.range.i} of ${r.range.n}: `) : ''}Searching ${esc(nd > 1 ? bnShort(r.days[0]) + ' to ' + bnShort(r.days[nd - 1]) : bnLong(r.day))} for ${plural(r.clients, 'client')}</h2>
        ${r.range && r.range.n > 1 ? `<div class="bnrange-bar" aria-label="Date range progress"><span class="kfaint">Date range ${esc(bnShort(r.range.from))} to ${esc(bnShort(r.range.to))}</span><span class="bnrange-dots">${Array.from({ length: r.range.n }, (_, k) => `<i class="${k + 1 < r.range.i ? 'ok' : k + 1 < r.range.i + (r.range.k || 1) ? 'now' : ''}"></i>`).join('')}</span></div>` : ''}
        <div class="bnsteps"><span><b>${r.ready || 0} of ${plural(r.clients, 'client')}</b> ready to look at below</span>
          <span><b>${r.gDone} of ${r.gTotal}</b> Google searches</span><span><b>${r.read}</b> ${r.read === 1 ? 'article' : 'articles'} read · ${plural(r.found, 'credited photo')} so far</span>${r.gTotal > r.gDone ? `<span>about <b>${plural(leftMin, 'min')}</b> left</span>` : ''}</div>
        ${r.waitUntil > Date.now() && !r.ask ? `<div class="bnnow">Next Google search in <b>${Math.ceil((r.waitUntil - Date.now()) / 1000)} s</b>. Searches are spaced 45 to 90 seconds apart, like a person, so Google does not ask "are you a robot?". You can start on the clients that are ready now.</div>` : ''}
        ${r.now ? `<div class="bnnow mono">${esc(r.now)}</div>` : ''}</div>
      <button class="btn kbtn" data-act="bnstop"${r.stop ? ' disabled' : ''}>${BNI.stop}${r.stop ? 'Stopping…' : 'Stop'}</button></section>`;
  }
  return '';
}
let BN_T = null;
function bnWatch() {
  clearInterval(BN_T);
  let saved = 0;
  BN_T = setInterval(async () => {
    if (state.shown !== 'bn') { clearInterval(BN_T); return; }
    const r = PP_NEWS.live() || await PP_NEWS.runInfo();
    const el = document.getElementById('bnRunBox');
    if (el && r && !r.end) el.innerHTML = bnRunCard(r);
    // 2026-12-28: another client is ready: shown at once (not while you are typing).
    if (r && !r.end && r.saved && r.saved !== saved && !/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) { const first = !saved; saved = r.saved; if (!first || !document.querySelector('.bnarts')) render(true); }
    // A search whose page was closed or refreshed stops sending its heartbeat: no more "Searching now".
    if (!r || r.end || Date.now() - (r.beat || 0) > 90000) { clearInterval(BN_T); render(true); }
  }, 1000);
}
function bnDoneCard(d, cls) {
  if (!d) return '';
  const names = Object.keys(d.clients || {});
  const arts = names.reduce((a, n) => a + (d.clients[n].arts || []).filter(x => !x.known).length, 0);
  const pics = names.reduce((a, n) => a + (d.clients[n].arts || []).filter(x => !x.known).reduce((b, x) => b + x.pics.length, 0), 0);
  // 4.133 (Ben, 2026-12-04): clients Google has not searched yet are not "nothing found".
  const wait = PP_NEWS.pendingOf(d), nw = wait.length;
  const empty = names.filter(n => !(d.clients[n].arts || []).length && !wait.includes(n) && !(d.clients[n].unread || []).length).length;
  const mins = Math.max(1, Math.round((d.ms || 0) / 60000));
  const when = d.end ? new Date(d.end) : null;
  const part = d.stopped || nw > 0 || (!d.done && d.retryAt > 0);
  const notYet = nw ? plural(nw, 'client is', 'clients are') + ' not searched yet, so ' + (nw === 1 ? 'it gets' : 'they get') + ' no No Image Found row. ' : '';
  const note = d.stopped ? 'This search was stopped before the end. ' + notYet + 'Search again to finish it.'
    : nw && d.retryAt > Date.now() ? 'Google asked "are you a robot?", so Google searches rest for a while. ' + notYet + 'PageProof searches ' + (nw === 1 ? 'it' : 'them') + ' by itself at ' + kClock(d.retryAt) + ' and keeps everything found so far. It never tries to get past a robot check.'
    : nw && d.gGaveUp ? 'Google asked "are you a robot?" 3 times for this day. ' + notYet + 'Press Search again later; the next morning run also tries again.'
    : nw ? notYet + 'Google was resting (robot check) when ' + (nw === 1 ? 'it' : 'they') + ' came up. Press Search again to finish.'
    : d.robot ? 'Google asked for a robot check, so Google text searches rest (an hour, longer if it happens again today). Google Lens keeps searching. PageProof never tries to get past a robot check.' : '';
  return `<section class="card bnrun done" aria-label="Search finished">${kSq(part ? KC.amber : KC.green, part ? BNI.stop : BNI.check, 48)}
    <div class="bnrm"><h2>${esc(bnLong(d.day))} ${part ? 'was partly searched' : 'is searched'} for ${plural(names.length, 'client')}</h2>
      <div class="bnsteps"><span>${d.by === 'auto' ? 'Ran by itself' : 'Searched'}${when ? ' at <b>' + esc(kClock(when)) + '</b>' + (when.toDateString() !== new Date().toDateString() ? ' on ' + esc(when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) : '') : ''}, took <b>${plural(mins, 'min')}</b></span>
        <span><b>${arts}</b> ${arts === 1 ? 'article' : 'articles'} with their credit</span><span><b>${pics}</b> credited ${pics === 1 ? 'photo' : 'photos'}</span>${nw ? `<span><b>${nw}</b> not searched yet</span>` : ''}
        ${(d.left || []).length ? `<span><b>${d.left.length}</b> left out: published on another day</span>` : ''}${empty ? `<span><b>${empty}</b> had nothing: No Image Found rows ready</span>` : ''}</div>
      ${note ? `<p class="kmuted" style="margin:6px 0 0">${esc(note)}</p>` : ''}</div>
    <div class="bnbtns" style="display:flex;flex-direction:column;gap:6px;align-items:stretch">${nw && d.retryAt > Date.now() ? `<button class="btn primary kbtn" data-act="bntry" data-v="${esc(d.day)}" title="Search now, while Google rests. If Google asks 'are you a robot?', it opens in a tab for you to answer.">${KI.search}Try anyway</button>` : ''}<button class="btn kbtn" data-act="bnsearch" data-v="${esc(d.day)}">${KI.search}Search again</button></div></section>`;
}

// ---------------------------------------------------------------- the day tab
function bnDayTable(d, cls, openKey) {
  const names = Object.keys(d.clients || {}).sort((a, b) => a.localeCompare(b));
  const rows = PP_NEWS.rowsOf(d, cls);
  const entered = new Set(rows.filter(r => r.entered).map(r => r.key));
  let h = '';
  for (const n of names) {
    const x = d.clients[n], arts = x.arts || [], wait = (x.gMiss || []).length > 0, unread = x.unread || [];
    // 4.138: what Google listed for this client, so a "nothing" can be checked against a by-hand search.
    const listed = (x.listed || []).filter(l => !arts.some(a => a.key === PP_NEWS.linkKey(l.url)));
    const ps = arts.reduce((a, b) => a + b.pics.length, 0);
    h += `<tr class="bncl"><td colspan="4" class="bnclh">${kAv(n)}<b>${esc(n)}</b><span class="kfaint">${esc((x.sites || []).join(', '))} · ${arts.length ? plural(arts.length, 'article') + ' · ' + plural(ps, 'photo') : wait ? 'not searched yet' : unread.length ? 'check by hand' : 'nothing with their credit'}${!wait && x.google != null ? ' · Google listed ' + plural(x.google, 'link') : ''}</span>
      ${(x.sugg || []).length ? `<span class="bnsugtag" title="${esc(x.sugg.join(' · '))}">New credit wording seen</span>` : ''}</td></tr>`;
    for (const a of arts) {
      const st = bnArtStat(a), key = n + '|' + a.key, sel = openKey === key;
      const portal = a.known ? '<span class="bntag done" title="Already entered in the portal (from its export)">In the portal</span>' : entered.has(key) ? '<span class="bntag done">✓ Entered</span>' : a.status === 'look' ? '<span class="bntag none">To look at</span>' : '<span class="bntag none">To enter</span>';
      h += `<tr class="bnart${sel ? ' sel' : ''}${a.status === 'skip' ? ' skip' : ''}" data-act="bnopen" data-v="${esc(key)}" tabindex="0"><td class="bnu"><span class="u">${esc(a.url)}</span><small>${esc(a.title)}</small></td>
        <td><span class="bnmini" title="${plural(a.pics.length, 'picture')}">${a.pics.slice(0, 2).map(p => bnPic(p.img)).join('')}${a.pics.length > 2 ? `<b class="kfaint">+${a.pics.length - 2}</b>` : ''}</span></td>
        <td>${a.status === 'skip' ? '<span class="bntag none">Not theirs</span>' : st.length ? st.map(bnTag).join('') : '<span class="bntag none">No photo kept</span>'}${a.via && a.via.length === 1 && a.via[0] === 'list' ? '<span class="bnvia" title="Google did not list this one. It came from the site\'s own list of the day.">site list</span>' : ''}</td><td>${portal}</td></tr>`;
    }
    if (unread.length) h += `<tr class="bnnone"><td colspan="2"><b>Check by hand:</b> <span class="kfaint">${plural(unread.length, 'article')} Google listed could not be opened, so no No Image Found row.</span>${unread.map(l => `<div><a href="${safeUrl(l.url)}" target="_blank" rel="noreferrer">${esc(l.title || l.url)}</a></div>`).join('')}</td><td><span class="bntag rec">Check by hand</span></td><td><span class="kfaint">No row yet</span></td></tr>`;
    if (listed.length) h += `<tr class="bnnone"><td colspan="4"><details><summary class="kfaint">${plural(listed.length, 'other article')} Google listed for ${esc(n)}, read with no credited photo found</summary>${listed.map(l => `<div><a href="${safeUrl(l.url)}" target="_blank" rel="noreferrer">${esc(l.title || l.url)}</a></div>`).join('')}</details></td></tr>`;
    if (!arts.length && unread.length) { /* the Check by hand row above */ }
    else if (!arts.length && wait) h += `<tr class="bnnone"><td class="kfaint" colspan="2">Not searched yet${d.robot || d.retryAt ? ': Google was resting after a robot check' : ''} (${esc((x.gMiss || []).join(', '))})</td><td><span class="bntag rec">Not searched</span></td><td><span class="kfaint">No row yet</span></td></tr>`;
    else if (!arts.length) h += `<tr class="bnnone"><td class="kfaint" colspan="2">No articles with their credit on ${esc(bnShort(d.day))}</td><td>${bnTag('none')}</td><td>${entered.has(n + '|none') ? '<span class="bntag done">✓ Entered</span>' : '<span class="bntag none">To enter</span>'}</td></tr>`;
  }
  return `<section class="card bntbl bnarts" aria-label="Articles"><table><colgroup><col><col style="width:116px"><col style="width:168px"><col style="width:140px"></colgroup><thead><tr><th>Article (URL Found)</th><th>Their photos</th><th>Found from URL</th><th>Portal</th></tr></thead><tbody>${h}</tbody></table>
    ${(d.left || []).length ? `<details class="bnleft"><summary>${plural(d.left.length, 'article')} left out: published on another day</summary>${d.left.map(l => `<div><a href="${safeUrl(l.url)}" target="_blank" rel="noreferrer">${esc(l.title || l.url)}</a> <span class="kfaint">published ${esc(bnShort(l.pub))} · ${esc(l.clients.join(', '))}</span></div>`).join('')}</details>` : ''}</section>`;
}
async function bnSide(day, cls, d) {
  const gUntil = await FC.textResting('google'), gRest = !!gUntil;
  const sites = [...new Set(cls.filter(c => c.on).flatMap(c => c.sites))];
  const c = await PP_NEWS.cfg();
  const miss = await PP_NEWS.missing();
  const days = [];
  for (let i = 7; i >= 1; i--) { const dd = PP_NEWS.dayStr(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - i)); const x = await PP_NEWS.getDay(dd); days.push([dd, PP_NEWS.dayDone(x) ? 'ok' : miss.includes(dd) ? 'miss' : 'off']); }
  const rows = d ? PP_NEWS.rowsOf(d, cls) : [];
  const ent = rows.filter(r => r.entered).length, none = rows.filter(r => r.statuses[0] === 'none').length;
  return `<div class="kstack">
    <section class="card bnside" aria-label="Where it looks"><div class="kh2">Where it looks</div><p class="kmuted">Google's results for the day, read once each.</p>
      <div class="ksr"><span class="keng big g">G</span><span class="kn1"><b>Google, date set to the day</b><span>"Client name" ${esc(String(sites[0] || 'nypost.com').split('.')[0].toUpperCase())}, ${esc(bnShort(day))} only. Same as by hand.</span></span><span class="cst ${gRest ? 'warn' : 'ok'}">${gRest ? 'Rests until ' + esc(kClock(gUntil)) : 'Working'}</span></div>
      <div class="ksr">${kSq(KC.grey, BNI.cal, 36)}<span class="kn1"><b>${c.auto ? 'Every morning at ' + esc(bnTime(c.time)) : 'Every morning is off'}</b><span>${c.auto ? 'Searches yesterday for every client that is on, while a PageProof page is open or the browser is running' : 'Turn it on in Past days'}</span></span></div></section>
    <section class="card bnside" aria-label="Last 7 days"><div class="kh2">Last 7 days</div><p class="kmuted">A day nobody searched stays yellow until it is done.</p>
      <div class="bndays">${days.map(([dd, k]) => `<button class="bnday ${k}${dd === day ? ' now' : ''}" data-act="bnday" data-v="${dd}">${esc(PP_NEWS.dayOf(dd).toLocaleDateString(undefined, { weekday: 'short' }))}<b>${PP_NEWS.dayOf(dd).getDate()}</b><i>${k === 'ok' ? '✓ done' : k === 'miss' ? 'to do' : 'not due'}</i></button>`).join('')}</div>
      ${miss.length ? `<div class="bncatch">${miss.length > 1 ? `<button class="btn primary kbtn" data-act="bnrange" data-v="${miss[0]}_${miss[miss.length - 1]}">Catch up all ${miss.length} days</button>` : `<button class="btn primary kbtn" data-act="bnsearch" data-v="${miss[0]}">Catch up ${esc(bnShort(miss[0]))}</button>`}<span class="kfaint">${plural(miss.length, 'day')} not searched</span></div>` : ''}
      <div class="bncatch"><button class="btn kbtn" data-act="bnrange">${BNI.cal}Search a date range</button><span class="kfaint">Back from time off? Pick the days.</span></div></section>
    ${d ? `<section class="card bnside" aria-label="Portal rows"><div class="kh2">Portal rows for ${esc(bnShort(day))} <span class="kfaint">${plural(rows.length, 'row')}</span></div>
      <div class="bnkv"><span>Entered in the portal</span><b>${ent}</b></div><div class="bnkv"><span>Ready, still to enter</span><b>${rows.length - ent}</b></div><div class="bnkv"><span>No Image Found rows among them</span><b>${none}</b></div>
      <div class="bnbtns"><button class="btn primary kbtn" data-act="bntab" data-v="rows">Open Portal rows</button></div></section>` : ''}</div>`;
}
const bnTime = t => { const [h, m] = String(t || '07:00').split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };

// ---------------------------------------------------------------- the article panel
function bnPanel(d, key) {
  const [n, ...rest] = key.split('|'), k = rest.join('|');
  const x = d.clients[n]; if (!x) return '';
  const a = (x.arts || []).find(y => y.key === k); if (!a) return '';
  const kept = a.pics.filter(p => p.status !== 'no');
  const pub = a.pub ? (a.pub === d.day ? `<span class="bnfact ok">✓ Published ${esc(bnLong(a.pub))}</span>` : `<span class="bnfact warn">Published ${esc(bnLong(a.pub))}</span>`) : '<span class="bnfact">No published date on the page</span>';
  const via = a.via.includes('google') && a.via.includes('list') ? 'Found by Google and the site\'s list' : a.via.includes('google') ? 'Found by Google' : 'Found only by the site\'s own list';
  const mark = (cap, words) => { let h = esc(cap); for (const w of words.sort((p, q) => q.length - p.length)) h = h.replace(new RegExp('(' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); return h; };
  const cl = (BNS.cls || []).find(c => c.name === n) || { words: [n] };
  const seg = (i, st) => `<div class="wseg kseg bnseg" role="group" aria-label="What is this photo">${[['new', 'New', 'N'], ['pool', 'Pool', 'P'], ['rec', 'Recycled', 'R'], ['no', 'Not theirs', 'X']].map(([v, l]) => `<button class="${st === v ? 'on' : ''}" data-act="bnpic" data-v="${i}:${v}" aria-pressed="${st === v}">${l}</button>`).join('')}</div>`;
  const photos = a.pics.map((p, i) => `<div class="bnphoto${p.status === 'no' ? ' off' : ''}">${bnPic(p.img)}<div>
      <div class="bnph"><b>Photo ${i + 1}</b><a class="kfaint" href="${safeUrl(p.img)}" target="_blank" rel="noreferrer">biggest copy on the page ${BNI.ext}</a></div>
      <div class="bncap">${mark(p.cap, cl.words)}</div>${seg(i, p.status)}
      <label class="bnfield"><span>Saved as</span><input class="mono" data-act="bnfile" data-v="${i}" value="${esc(p.file)}" aria-label="File name for photo ${i + 1}"></label>
      <label class="bnfield"><span>Artwork Description</span><input data-act="bndesc" data-v="${i}" value="${esc(p.desc)}" aria-label="Artwork description for photo ${i + 1}"></label>
      ${p.hint ? `<div class="bnhint warn"><div><b>Looks like a photo ${esc(n)} already has</b><br>Lines up with <b>${esc(p.hint.file)}</b>${p.hint.rel ? ` <span class="kfaint">(${esc(p.hint.rel.split('/').slice(-4, -1).join(' › '))})</span>` : ''}. You decide: press Recycled if it is the same shot.</div></div>` : ''}
      ${p.pool ? '<div class="bnhint info">The caption says pool, so this is suggested as New Image-Pool.</div>' : ''}</div></div>`).join('');
  const c = BNS.cfg || {};
  return `<aside class="bnpanel" id="bnPanel" aria-label="${esc(a.title)}"><div class="bnpanh">${kSq(KC.blue, BNI.news, 36)}<div class="kn1"><b>${esc(a.title || a.url)}</b><a href="${safeUrl(a.url)}" target="_blank" rel="noreferrer" class="kfaint">${esc(a.url)}</a></div><button class="kx" data-act="bnclose" title="Close (Esc)" aria-label="Close">${BNI.x}</button></div>
    <div class="bnpanb"><div class="bnfacts">${pub}<span class="bnfact ok">✓ ${esc(n)}'s credit under ${plural(a.pics.length, 'picture')}</span><span class="bnfact">${via}</span>${a.saved ? `<span class="bnfact ok">✓ ${plural(a.saved, 'photo')} saved</span>` : ''}${a.proof ? '<span class="bnfact ok">✓ Proof PDF saved</span>' : ''}</div>
      ${photos}</div>
    <div class="bnopts"><label><input type="checkbox" id="bnProofOn" ${c.proof !== false ? 'checked' : ''}> Also save a proof PDF of the article (publish date and address printed on it)</label>
      <label><input type="checkbox" id="bnSoonOn" ${c.soon !== false ? 'checked' : ''}> Search these photos for copies first, once they are in Google Drive</label></div>
    <div class="bnpanf"><button class="btn primary kbtn" data-act="bnsave" data-v="${esc(key)}"${kept.length ? '' : ' disabled data-why="Every photo is marked Not theirs."'}>${BNI.down}Save ${plural(kept.length, 'photo')}</button>
      <button class="btn kbtn" data-act="bnskip" data-v="${esc(key)}">${a.status === 'skip' ? 'Use this article again' : 'Not theirs: skip article'}</button>
      <a class="btn kbtn" href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">${BNI.ext}Open article</a><span class="sp"></span>
      <span class="bnkeys"><b>N</b> new <b>P</b> pool <b>R</b> recycled <b>X</b> not theirs <b>J</b>/<b>K</b> next/previous</span></div>
    <p class="bnwhere">Saves to Downloads › PageProof › Breaking News › ${esc(n)} › ${esc(PP_NEWS.dots(d.day))}. Nothing is ever written to Google Drive.</p></aside>`;
}

// ---------------------------------------------------------------- the page
V.bn = async () => {
  await bnMergeFill().catch(() => {});
  if (!BN_TABS.includes(routeArg('tab') || 'day')) history.replaceState(null, '', '#bn');
  const TAB = state.bnTab = BN_TABS.includes(routeArg('tab')) ? routeArg('tab') : 'day';
  // #bn?range=FROM_TO (Home, the check-in card) opens the date range box with those days.
  if (routeArg('range') && !BNS.rangeSeen) { BNS.rangeSeen = routeArg('range'); const [f, t] = routeArg('range').split('_'); BNS.range = { from: f, to: t || f, again: false }; }
  const cfg = BNS.cfg = await PP_NEWS.cfg();
  const cls = BNS.cls = await PP_NEWS.clients();
  const days = await PP_NEWS.dayList();
  const y = PP_NEWS.yesterday();
  const day = state.bnDay = /^\d{4}-\d\d-\d\d$/.test(routeArg('day') || '') ? routeArg('day') : y;
  const d = await PP_NEWS.getDay(day);
  const run = PP_NEWS.live() || await PP_NEWS.runInfo();
  const running = run && !run.end && Date.now() - (run.beat || 0) < 90000;
  if (running) bnWatch();
  const rowsN = d ? PP_NEWS.rowsOf(d, cls).filter(r => !r.entered).length : 0;
  // 2026-12-02 (Ben): until a client is added, only the Clients tab shows.
  const tabs = cls.length ? [['day', day === y ? 'Yesterday' : bnShort(day)], ['clients', 'Clients', cls.length], ['rows', 'Portal rows', rowsN], ['past', 'Past days'], ['stats', 'Stats']] : [['clients', 'Clients', 0]];
  const ctl = `<div class="rvn-ctl kctl"><div class="utabs" role="tablist" aria-label="Breaking News">${tabs.map(([v, l, c]) => `<button role="tab" aria-selected="${v === TAB}" class="${v === TAB ? 'on' : ''}" data-act="bntab" data-v="${v}">${esc(l)}${c ? ` <span>${c}</span>` : ''}</button>`).join('')}</div><span class="sp"></span>
    <button class="btn kbtn" data-act="bnhow" aria-expanded="${BNS.how}">${KI.info}How it works</button><button class="btn kbtn" data-act="bntab" data-v="past">${BNI.cal}${cfg.auto ? 'Every morning at ' + esc(bnTime(cfg.time)) : 'Every morning: off'}</button></div>`;
  const how = BNS.how ? `<section class="card chow" aria-label="How it works"><div class="kh2">How it works</div>
    ${[[KC.blue, KI.search, 'Find the day\'s articles', 'Google with the date set to that day ("Name" NYPOST), one search for each client and news site, like by hand'], [KC.purple, BNI.news, 'Read each article once', 'Pictures whose caption has the client\'s credit are kept, with the biggest copy. Articles published on another day are left out'], [KC.green, BNI.down, 'Save and enter', 'Save the photos with the firm\'s names, then enter one portal row per article, and a No Image Found row when there was nothing']]
      .map(([c, i, b, t], k) => `<div class="chs"><span class="chn">${k + 1}</span>${kSq(c, i, 32)}<span class="kn1"><b>${b}</b><span>${t}</span></span></div>`).join('')}
    <p class="kfoot">Nothing is written to Google Drive. Photos and proof PDFs go to Downloads › PageProof › Breaking News. Move them into Drive yourself, as now.</p></section>` : '';

  let body = '', panel = '';
  if (!cls.length && TAB !== 'clients') {
    body = ppEmpty(BNI.news, 'Add your Breaking News clients', 'For each one, PageProof needs the news sites to check (like nypost.com). After that, it searches the day before every morning and gets the portal rows ready.', `<button class="btn primary kbtn" data-act="bntab" data-v="clients">${BNI.plus}Add a Breaking News client</button>`);
  } else if (TAB === 'day') {
    const sel = `<label class="bndate">${BNI.cal}<span>Search date</span><select data-act="bnpickday" aria-label="Search date">${[...new Set([y, ...days, day])].sort().reverse().slice(0, 60).map(s => `<option value="${s}" ${s === day ? 'selected' : ''}>${esc(bnLong(s))}${s === y ? ' (yesterday)' : ''}</option>`).join('')}</select></label>`;
    const due = cls.filter(c => PP_NEWS.dueFor(c, day));
    const cmd = `<div class="bncmd">${sel}<button class="btn primary kbtn" data-act="bnsearch" data-v="${day}"${running || !due.length ? ' disabled' : ''}${!due.length ? ' data-why="No client is due that day. Check their news sites on the Clients tab."' : ''}>${KI.search}Search ${esc(day === y ? 'yesterday' : bnShort(day))} for ${plural(due.length, 'client')}</button><button class="btn kbtn" data-act="bnrange"${running ? ' disabled' : ''}>${BNI.cal}Search a date range</button><span class="sp"></span><span class="kfaint">Today is ${esc(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }))}</span></div>`;
    const live = running ? `<div id="bnRunBox">${bnRunCard(run)}</div>` : run && !run.end && run.day === day && d && PP_NEWS.pendingOf(d).length ? `<section class="card bnrun" aria-label="Search stopped"><div class="bnrm"><h2>The last search stopped part way</h2><p class="kmuted" style="margin:4px 0 0">Its PageProof page was closed or refreshed, which stops a Breaking News search. Everything found so far is kept. It carries on by itself in a few seconds, or press Search again.</p></div></section>` : '';
    const main = d ? (running && (run.days || [run.day]).includes(day) ? '' : bnDoneCard(d, cls)) + bnDayTable(d, cls, routeArg('open')) : (running ? '' : ppEmpty(BNI.news, esc(bnLong(day)) + ' is not searched yet', cfg.auto ? 'It runs by itself every morning at ' + esc(bnTime(cfg.time)) + ', or press Search now.' : 'Press Search to run it now.'));
    body = `${cmd}<div class="bngrid"><div class="kstack">${live}${main}${await bnBackCard(cls).catch(() => '')}</div>${await bnSide(day, cls, d)}</div>`;
    if (d && routeArg('open')) panel = bnPanel(d, routeArg('open'));
  } else if (TAB === 'clients') body = await bnClientsTab(cls, cfg), panel = routeArg('client') ? bnClientPanel(cls.find(c => c.name === routeArg('client')), await PP_NEWS.quiet().catch(() => null)) : '';
  else if (TAB === 'rows') body = await bnRowsTab(day, d, cls, days, y);
  else if (TAB === 'past') body = await bnPastTab(days, cls, cfg, y);
  else body = await bnStatsTab(cls);
  document.body.classList.toggle('cpopen', !!panel);
  return head('Copies found', 'Breaking News', '') + `<div class="rvn kpn bnp${panel ? ' withbn' : ''}" data-tab="${TAB}">${ctl}${how}${body}</div>${panel}${BNS.pick ? bnPickBox() : ''}${BNS.range ? await bnRangeBox(running) : ''}`;
};

// ---------------------------------------------------------------- gone quiet (Ben, 2026-12-03)
// No article with one of the client's photos for over 7 days: time to check in with them.
// Look back for photos that were in the paper (search pick 5): how far it is.
async function bnBackCard(cls) {
  if (typeof PP_BACK === 'undefined' || !cls.some(c => c.on && c.sites.length)) return '';
  const s = await PP_BACK.state(), P = PP_BACK.progress(s, cls), k = await FC.keep(), paused = (await api.storage.local.get('fcPause')).fcPause;
  const rest = await FC.textResting('google'), mon = m => new Date(m + '-15T12:00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  const why = !s.on ? ['', 'Paused'] : P.finished ? ['ok', 'Done'] : !k.on || paused ? ['', 'Waits for Keep searching'] : P.quiet ? ['warn', 'Google shows no articles lately'] : rest || (s.day.stop && s.day.d === PP_NEWS.dayStr(new Date())) ? ['', 'Google is resting'] : ['ok', P.now ? 'Now at ' + mon(P.now.m) : 'On'];
  const at = [0, 12, 24, 35].map(i => P.months[i]);
  return `<section class="card bnback" id="bnBack" aria-label="Look back for published photos"><div class="bnbh"><span><b>Look back for published photos</b><span class="ktag ${why[0]}">${esc(why[1])}</span></span>${P.finished ? '' : `<button class="btn kbtn" data-act="bnback" data-v="${s.on ? 0 : 1}">${s.on ? 'Pause' : KI.play + 'Resume'}</button>`}</div>
    <p class="kmuted">Searches your clients' papers month by month, back to 3 years ago, about ${PP_BACK.A_DAY} searches a day. A photo that was in the paper gets the tag Published. If it was never searched, it goes near the front of the line.</p>
    <div class="bnbn"><span><b class="num">${P.done} of ${P.total}</b> months done</span><span><b class="num">${s.read.toLocaleString()}</b> ${s.read === 1 ? 'article' : 'articles'} read</span><span><b class="num">${s.tagged.toLocaleString()}</b> ${s.tagged === 1 ? 'photo' : 'photos'} tagged Published</span><span><b class="num">${s.fresh.toLocaleString()}</b> of those never searched before</span></div>
    <div class="bnbm" role="img" aria-label="${P.done} of ${P.total} months done">${P.months.map(x => `<i class="${x.done ? 'd' : x.n ? 'n' : ''}" title="${esc(mon(x.m))}: ${x.n} of ${x.of} searches done"></i>`).join('')}</div><div class="bnbx">${at.map(x => `<span>${esc(mon(x.m))}</span>`).join('')}</div></section>`;
}
const bnAgo = n => n === 0 ? 'today' : n === 1 ? 'yesterday' : plural(n, 'day') + ' ago';
const bnQuietWhy = r => r.never ? 'No photo found since they were added (' + esc(bnShort(r.from)) + ', ' + plural(r.days, 'day') + ')' : 'Last photo found ' + esc(bnShort(r.last)) + ' (' + plural(r.days, 'day') + ' ago)';
const bnCheckLine = k => k ? '<b>' + esc(k.by || 'Someone') + ' checked in ' + esc(new Date(k.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + '</b>' + (k.note ? ' · “' + esc(k.note) + '”' : '') : '';
function bnQuietCard(Q) {
  if (!Q || (!Q.quiet.length && !(Q.behind || []).length)) return '';
  // Date range (2026-12-03): over the limit only because days were not searched. Search them first.
  const bh = r => `<div class="bnq"><span>${kAv(r.name)}</span><div class="bnqt"><b>${esc(r.name)}</b><span>${bnQuietWhy(r)} · ${plural(r.unsearched, 'day was', 'days were')} not searched (${esc(bnShort(r.missFrom))}${r.missTo !== r.missFrom ? ' to ' + esc(bnShort(r.missTo)) : ''})</span></div>
    <button class="btn primary kbtn sm" data-act="bnrange" data-v="${r.missFrom}_${r.missTo}">Search those days</button><button class="btn kbtn sm" data-act="bnclopen" data-v="${esc(r.name)}">Open</button></div>`;
  const behind = (Q.behind || []).length ? `<section class="card bnquiet bnbehind" aria-label="Search the missed days first"><div class="kh2">${kSq(KC.blue, BNI.cal, 32)}<div><b>Search the missed days first: ${plural(Q.behind.length, 'client')}</b><span class="kfaint">Nothing found for over ${plural(Q.lim, 'day')}, but some of those days were never searched. Days not searched don't count toward the check-in alert.</span></div></div>${Q.behind.map(bh).join('')}</section>` : '';
  if (!Q.quiet.length) return behind;
  const row = r => `<div class="bnq"><span>${kAv(r.name)}</span><div class="bnqt"><b>${esc(r.name)}</b><span>${bnQuietWhy(r)}${r.unsearched ? ' · ' + plural(r.unsearched, 'day was', 'days were') + ' not searched' : ''}</span>${r.check ? `<span class="kfaint">${bnCheckLine(r.check)}</span>` : ''}</div>
    <button class="btn primary kbtn sm" data-act="bncheckin" data-v="${esc(r.name)}">Checked in</button><button class="btn kbtn sm" data-act="bnclopen" data-v="${esc(r.name)}">Open</button></div>`;
  return `<section class="card bnquiet" aria-label="Time to check in"><div class="kh2">${kSq(KC.amber, BNI.news, 32)}<div><b>Time to check in with ${plural(Q.quiet.length, 'client')}</b><span class="kfaint">No link with one of their photos found for over ${plural(Q.lim, 'day')}. Reach out, then press Checked in so the ${plural(Q.lim, 'day')} start again.</span></div></div>${Q.quiet.map(row).join('')}</section>` + behind;
}

// ---------------------------------------------------------------- Clients tab
async function bnClientsTab(cls, cfg) {
  const all = (await FC.DB.all('clients')).map(c => c.name).filter(n => !cls.some(c => c.name === n)).sort((a, b) => a.localeCompare(b));
  const last = {};
  for (const day of (await PP_NEWS.dayList()).slice(0, 7)) { const d = await PP_NEWS.getDay(day); if (!d) continue; for (const [n, x] of Object.entries(d.clients || {})) if (!last[n]) last[n] = [day, (x.arts || []).length, (x.arts || []).reduce((a, b) => a + b.pics.length, 0)]; }
  const add = `<div class="bncmd"><label class="ksearch bnadd">${BNI.plus}<input id="bnAddName" list="bnAddList" placeholder="Add a Breaking News client: type or pick a name" aria-label="Client name"><datalist id="bnAddList">${all.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label><button class="btn primary kbtn" data-act="bnaddcl">Add</button><span class="sp"></span>
    <label class="btn kbtn bnfilebtn">${BNI.down}Learn from a portal export<input type="file" id="bnExport" accept=".xlsx,.xls,.csv" data-act="bnexport" hidden></label></div>`;
  if (!cls.length) return add + ppEmpty(BNI.news, 'No Breaking News clients yet', `Type a client's name above (their PageProof client name, so the recycled check can use their photos), then add their news sites. Or press <b>Learn from a portal export</b> with the file from the portal's BN URLS › Export button: PageProof learns their news sites and the articles already entered.`);
  const Q = await PP_NEWS.quiet().catch(e => { console.warn('PageProof Breaking News quiet:', e); return null; });
  const qBy = new Map(((Q && Q.rows) || []).map(r => [r.name, r]));
  const qCell = cl => { const r = qBy.get(cl.name); if (!r) return '<span class="kfaint">—</span>'; if (!r.from) return '<span class="kfaint">Not searched yet</span>';
    return r.quiet ? `<span class="bntag none bnqtag">${r.never ? 'None since added' : esc(bnShort(r.last))} · ${plural(r.days, 'day')}</span>` : r.never ? `<span class="kfaint">None yet (added ${esc(bnShort(r.from))})</span>` : `<span>${esc(bnShort(r.last))}</span> <span class="kfaint">${bnAgo(r.days)}</span>`; };
  const row = cl => { const l = last[cl.name], v = esc(cl.name);
    return `<tr class="${cl.on ? '' : 'off'}${routeArg('client') === cl.name ? ' sel' : ''}" data-act="bnclopen" data-v="${v}" tabindex="0"><td>${kAv(cl.name)}<b>${v}</b></td><td>${cl.sites.map(s => `<span class="bnchip">${esc(s)}</span>`).join('') || '<span class="bntag rec">Add a news site</span>'}</td>
      <td>${cl.words.map(w => `<span class="bnchip">${esc(w)}</span>`).join('')}${Object.keys(cl.suggest).length ? '<span class="bnsugtag">New wording seen</span>' : ''}</td><td>${cl.on ? (cl.weekdays ? 'Weekdays' : 'Every day') : 'Off'}</td>
      <td class="kfaint">${l ? esc(bnShort(l[0])) + ': ' + (l[1] ? plural(l[1], 'article') + ' · ' + plural(l[2], 'photo') : 'nothing') : 'Not searched yet'}</td><td>${cl.on && cl.sites.length ? qCell(cl) : '<span class="kfaint">—</span>'}</td><td>${esc(cl.who || '')}</td>
      <td><button class="btn kbtn" data-act="bnone" data-v="${v}"${cl.sites.length ? '' : ' disabled data-why="Add a news site first."'}>${BNI.play}Search yesterday</button></td></tr>`; };
  return add + bnQuietCard(Q) + `<section class="card bntbl" aria-label="Breaking News clients"><table><thead><tr><th>Client</th><th>News sites</th><th>Credit wordings</th><th>Searched</th><th>Last result</th><th>Last photo found</th><th>Who does it</th><th></th></tr></thead><tbody>${cls.map(row).join('')}</tbody></table></section>`;
}
function bnClientPanel(cl, Q) {
  if (!cl) return '';
  const q = Q && Q.rows.find(r => r.name === cl.name);
  const qCard = q && q.from ? `<section class="bncard${q.quiet ? ' bnqwarn' : ''}"><div class="kh2">Last photo found</div>
        <p class="kmuted">${q.never ? 'None yet. Added to Breaking News ' + esc(bnShort(q.from)) + ' (' + plural(q.days, 'day') + ' ago).' : esc(bnLong(q.last)) + ' (' + bnAgo(q.days) + ').'}${q.quiet ? ` <b>Over ${plural(Q.lim, 'day')} with nothing: time to check in.</b>` : ''}${q.unsearched ? ' ' + plural(q.unsearched, 'day was', 'days were') + ' not searched in that time' + (q.behind ? ', so search those first: days not searched don\'t count toward the alert.' : '.') : ''}</p>
        ${q.check ? `<p class="kmuted">${bnCheckLine(q.check)}</p>` : ''}${q.unsearched ? `<button class="btn${q.behind ? ' primary' : ''} kbtn sm" data-act="bnrange" data-v="${q.missFrom}_${q.missTo}">${BNI.cal}Search the ${plural(q.unsearched, 'missed day')}</button> ` : ''}<button class="btn${q.quiet ? ' primary' : ''} kbtn sm" data-act="bncheckin" data-v="${esc(cl.name)}">Checked in</button></section>` : '';
  const v = esc(cl.name), sug = Object.entries(cl.suggest).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const ex = PP_NEWS.fileName(PP_NEWS.yesterday(), 'Subject', cl.last, false), exP = PP_NEWS.fileName(PP_NEWS.yesterday(), 'Subject', cl.last, true);
  return `<aside class="bnpanel bnclp" id="bnClPanel" aria-label="${v}"><div class="bnpanh">${kAv(cl.name)}<div class="kn1"><b>${v}</b><span class="kfaint">Breaking News${cl.portalNo ? ' · portal client ' + esc(cl.portalNo) : ''}${cl.lastEntered ? ' · newest entered ' + esc(bnShort(cl.lastEntered)) : ''}</span></div><button class="kx" data-act="bnclclose" title="Close" aria-label="Close">${BNI.x}</button></div>
    <div class="bnpanb">${qCard}
      <section class="bncard"><div class="kh2">Search their news every day <span class="sp"></span>${kSwitch(`data-act="bnclon" data-v="${v}"`, cl.on, 'Search ' + cl.name)}</div>
        <label class="bnrow"><input type="checkbox" data-act="bnclweek" data-v="${v}" ${cl.weekdays ? 'checked' : ''}> Weekdays only (Saturday and Sunday are not searched)</label></section>
      <section class="bncard"><div class="kh2">News sites</div><p class="kmuted">Where their work is printed.${Object.keys(cl.known).length ? ' ' + Object.keys(cl.known).length.toLocaleString() + ' articles already in the portal are skipped.' : ''}</p>
        <div>${cl.sites.map(s => `<span class="bnchip ed">${esc(s)}<button class="kx" data-act="bnsitedel" data-v="${v}" data-s="${esc(s)}" aria-label="Remove ${esc(s)}">${BNI.x}</button></span>`).join('')}</div>
        <div class="bnaddrow"><input id="bnNewSite" data-v="${v}" placeholder="Add a site, like nypost.com" aria-label="Add a news site"><button class="btn kbtn" data-act="bnsiteadd" data-v="${v}">${BNI.plus}Add</button></div></section>
      <section class="bncard"><div class="kh2">Credit wordings</div><p class="kmuted">What the caption says under their photos. The name itself always counts.</p>
        <div>${cl.words.map((w, i) => `<span class="bnchip ed">${esc(w)}${i ? `<button class="kx" data-act="bnworddel" data-v="${v}" data-w="${esc(w)}" aria-label="Remove ${esc(w)}">${BNI.x}</button>` : ''}</span>`).join('')}</div>
        <div class="bnaddrow"><input id="bnNewWord" data-v="${v}" placeholder="Add a wording, like ${esc(cl.name)}/NY Post" aria-label="Add a credit wording"><button class="btn kbtn" data-act="bnwordadd" data-v="${v}">${BNI.plus}Add</button></div>
        ${sug.map(([t, n]) => `<div class="bnhint warn"><div><b>New wording seen ${n === 1 ? 'once' : n + ' times'}:</b> "${esc(t)}"</div><button class="btn kbtn sm" data-act="bnsugadd" data-v="${v}" data-w="${esc(t)}">Add it</button><button class="btn kbtn sm" data-act="bnsugno" data-v="${v}" data-w="${esc(t)}">Not theirs</button></div>`).join('')}</section>
      <section class="bncard"><div class="kh2">File names</div><p class="kmuted">How saved photos are named, the firm's way.</p>
        <label class="bnfield"><span>Last name in file names</span><input data-act="bnlast" data-v="${v}" value="${esc(cl.last)}" aria-label="Last name in file names"></label>
        <div class="bnfield"><span>New photo</span><span class="mono">${esc(ex)}</span></div><div class="bnfield"><span>Pool photo</span><span class="mono">${esc(exP)}</span></div></section>
      <section class="bncard"><div class="kh2">Portal and team</div>
        <label class="bnfield"><span>Portal client number</span><input data-act="bnportalno" data-v="${v}" value="${esc(cl.portalNo)}" placeholder="like 2893" aria-label="Portal client number"></label>
        <label class="bnfield"><span>Who does it</span><input data-act="bnwho" data-v="${v}" value="${esc(cl.who)}" placeholder="a name" aria-label="Who does it"></label></section>
    </div>
    <div class="bnpanf"><button class="btn primary kbtn" data-act="bnone" data-v="${v}"${cl.sites.length ? '' : ' disabled data-why="Add a news site first."'}>${BNI.play}Search yesterday</button><span class="sp"></span><button class="btn kbtn" data-act="bncldrop" data-v="${v}">Take off Breaking News</button></div></aside>`;
}

// ---------------------------------------------------------------- Portal rows tab
async function bnRowsTab(day, d, cls, days, y) {
  const sel = `<label class="bndate">${BNI.cal}<span>Search date</span><select data-act="bnpickday" aria-label="Search date">${[...new Set([y, ...days, day])].sort().reverse().slice(0, 30).map(s => `<option value="${s}" ${s === day ? 'selected' : ''}>${esc(bnLong(s))}</option>`).join('')}</select></label>`;
  if (!d) return `<div class="bncmd">${sel}</div>${ppEmpty(BNI.news, esc(bnLong(day)) + ' is not searched yet', 'Portal rows are made from a day\'s search.', `<button class="btn primary kbtn" data-act="bnsearch" data-v="${day}">${KI.search}Search it now</button>`)}`;
  const rows = PP_NEWS.rowsOf(d, cls);
  const show = BNS.rowsShow === 'entered' ? rows.filter(r => r.entered) : BNS.rowsShow === 'all' ? rows : rows.filter(r => !r.entered);
  const looking = Object.values(d.clients || {}).reduce((a, x) => a + (x.arts || []).filter(z => z.status === 'look' && !z.known).length, 0);
  const cp = (txt, label) => txt ? `<button class="bncp" data-act="bncopy" data-v="${esc(txt)}" title="Copy ${esc(label)}">${BNI.copy}<span>${esc(txt)}</span></button>` : '<span class="kfaint">(blank)</span>';
  const detail = r => {
    const out = [];
    if (r.news.length) out.push(`<div class="bnsub"><b>#Found (New)</b> URL ${cp('1', 'URL count')} Image ${cp(String(r.news.length), 'image count')}</div>` + r.news.map((p, i) => `<div class="bnsub"><span class="kfaint">Image URL ${i + 1}</span>${cp(p.img, 'Image URL ' + (i + 1))}<span class="kfaint">Upload Image ${i + 1}</span><span class="mono">${esc(p.file)}</span><span class="kfaint">Artwork Description ${i + 1}</span>${cp(p.desc, 'Artwork Description ' + (i + 1))}</div>`).join(''));
    if (r.pools.length) out.push(`<div class="bnsub"><b>#Found (Pool)</b> URL ${cp('1', 'URL count')} Image ${cp(String(r.pools.length), 'image count')}</div>` + r.pools.map((p, i) => `<div class="bnsub"><span class="kfaint">Pool Image URL ${i + 1}</span>${cp(p.img, 'Pool Image URL ' + (i + 1))}<span class="kfaint">Upload Pool Image ${i + 1}</span><span class="mono">${esc(p.file)}</span></div>`).join(''));
    if (r.recs.length) out.push(`<div class="bnsub"><b>#Found (Recycled)</b> ${cp(String(r.recs.length), 'recycled count')}</div>` + r.recs.map((p, i) => `<div class="bnsub"><span class="kfaint">Copyright File Name ${i + 1}</span>${p.file ? cp(p.file, 'Copyright File Name ' + (i + 1)) : '<span class="kfaint">(type it)</span>'}<span class="kfaint">Original Article URL ${i + 1}</span><span class="kfaint">(find it by hand)</span></div>`).join(''));
    return out.join('');
  };
  return `<div class="bncmd">${sel}${kSeg('Which rows', 'bnrowsshow', [['ready', 'Ready <span>' + rows.filter(r => !r.entered).length + '</span>'], ['entered', 'Entered <span>' + rows.filter(r => r.entered).length + '</span>'], ['all', 'All <span>' + rows.length + '</span>']], BNS.rowsShow)}<span class="sp"></span>
      <button class="btn kbtn" data-act="bncsv" data-v="${day}">${BNI.down}Download as spreadsheet</button><button class="btn primary kbtn" data-act="bnfill" data-v="${day}"${rows.some(r => !r.entered) ? '' : ' disabled data-why="Every row is entered."'}>${BNI.fill}Fill the portal for me</button></div>
    <div class="kbar info">${kSq(KC.blue, KI.info, 28)}<div><b>Same order as the portal's Add URLs form</b><span>Press a field to copy it, or press Fill the portal for me: PageProof types each row into the open Add URLs form and attaches the photos. You check it and press ADD URL yourself.${looking ? ' ' + plural(looking, 'article is', 'articles are') + ' not looked at yet: rows use what PageProof suggested.' : ''}</span></div></div>
    <section class="card bntbl bnrows" aria-label="Portal rows"><table><thead><tr><th>Search Date</th><th>Client</th><th>URL Found</th><th>Found from URL</th><th>Portal</th></tr></thead><tbody>
      ${show.map(r => `<tr class="${r.entered ? 'ent' : ''}"><td>${cp(r.date, 'Search Date')}</td><td><b>${esc(r.client)}</b>${r.portalNo ? `<span class="kfaint"> · ${esc(r.portalNo)}</span>` : ''}</td><td class="bnu">${r.url ? cp(r.url, 'URL Found') : '<span class="kfaint">(blank)</span>'}${detail(r)}</td>
        <td>${r.statuses.map(bnTag).join('')}</td><td>${r.entered ? `<button class="bntag done bnent" data-act="bnentered" data-v="${esc(r.key)}" data-on="0" title="Press to undo">✓ Entered</button>` : `<button class="btn kbtn sm" data-act="bnentered" data-v="${esc(r.key)}" data-on="1">Mark entered</button>`}</td></tr>`).join('') || `<tr><td colspan="5" class="kfaint" style="padding:18px">${BNS.rowsShow === 'ready' ? 'Every row of this day is entered.' : 'No rows here.'}</td></tr>`}
    </tbody></table></section>`;
}
// The portal tab picker for Fill the portal for me.
function bnPickBox() {
  const p = BNS.pick;
  return `<div class="bnscrim" data-act="bnpickx"></div><div class="bnmodal" role="dialog" aria-label="Which tab is the portal?"><div class="bnpanh">${kSq(KC.blue, BNI.fill, 36)}<div class="kn1"><b>Which tab is the portal?</b><span class="kfaint">Open the client's BN URLS › Add URLs form in the portal, then pick that tab.</span></div><button class="kx" data-act="bnpickx" aria-label="Close">${BNI.x}</button></div>
    <div class="bnpanb">${p.tabs.length ? p.tabs.map(t => `<button class="bntabpick${t.mine ? ' mine' : ''}" data-act="bnpicktab" data-v="${t.id}"><b>${esc(t.title || t.host)}</b><span class="kfaint">${esc(t.host)}${t.mine ? ' · used last time' : ''}</span></button>`).join('') : '<p class="kmuted">No website tabs are open. Open the portal in a tab, then press Fill the portal for me again.</p>'}</div></div>`;
}

// ---------------------------------------------------------------- search a date range (Ben, 2026-12-03)
// "Sometimes we have to search multiple days at a time due to being out a couple days or holidays
// or vacations." Pick From and To: each day is searched one after another and saved as its own
// day, with its own portal rows and Search Date, the same as a normal morning.
async function bnRangeBox(running) {
  const R = BNS.range, L = PP_NEWS.rangeLimits();
  if (!R.from) { const m = await PP_NEWS.missing(); R.from = m[0] || L.max; R.to = m.length ? m[m.length - 1] : L.max; }
  const G = await PP_NEWS.rangeDays(R.from, R.to, { again: R.again });
  R.from = G.from; R.to = G.to;
  const done = G.days.filter(x => x.due && x.done).length, off = G.days.filter(x => !x.due).length, n = G.todo.length;
  const cls = (await PP_NEWS.clients()).filter(c => c.on && c.sites.length);
  const quick = [['Yesterday', L.max, L.max], ['Last 3 days', PP_NEWS.addDays(L.max, -2), L.max], ['Last 7 days', PP_NEWS.addDays(L.max, -6), L.max], ['Last 14 days', PP_NEWS.addDays(L.max, -13), L.max]];
  // Since the newest day searched: the usual "I'm back" pick.
  const list = await PP_NEWS.dayList();
  let lastDone = '';
  for (const day of list) { const d = await PP_NEWS.getDay(day); if (PP_NEWS.dayDone(d)) { lastDone = day; break; } }
  if (lastDone && lastDone < L.max) quick.unshift(['Since ' + bnShort(lastDone), PP_NEWS.addDays(lastDone, 1) < L.min ? L.min : PP_NEWS.addDays(lastDone, 1), L.max]);
  const chip = ([l, f, t]) => `<button class="bnrq${f === G.from && t === G.to ? ' on' : ''}" data-act="bnrquick" data-v="${f}_${t}">${esc(l)}</button>`;
  const cell = x => `<span class="bnrd ${!x.due ? 'off' : x.done && !R.again ? 'ok' : 'todo'}" title="${esc(bnLong(x.day))}: ${!x.due ? 'no client is due' : x.done ? (R.again ? 'searched before, searched again' : 'already searched, left alone') : 'will be searched'}">${esc(PP_NEWS.dayOf(x.day).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2))}<b>${PP_NEWS.dayOf(x.day).getDate()}</b></span>`;
  const mins = Math.max(1, Math.round(n * cls.reduce((a, c) => a + c.sites.length, 0) * 0.35));
  return `<div class="bnscrim" data-act="bnrangex"></div><div class="bnmodal bnrange" id="bnRange" role="dialog" aria-label="Search a date range"><div class="bnpanh">${kSq(KC.blue, BNI.cal, 36)}<div class="kn1"><b>Search a date range</b><span class="kfaint">For days nobody searched, like time off or holidays. Each day is searched and saved on its own, with its own portal rows.</span></div><button class="kx" data-act="bnrangex" aria-label="Close">${BNI.x}</button></div>
    <div class="bnpanb">
      <div class="bnrq-row">${quick.map(chip).join('')}</div>
      <div class="bnrdates"><label class="bndate">${BNI.cal}<span>From</span><input type="date" id="bnRFrom" data-act="bnrfrom" value="${G.from}" min="${L.min}" max="${L.max}" aria-label="From"></label>
        <label class="bndate"><span>To</span><input type="date" id="bnRTo" data-act="bnrto" value="${G.to}" min="${L.min}" max="${L.max}" aria-label="To"></label></div>
      <div class="bnrcal" aria-label="Days in the range">${G.days.map(cell).join('')}</div>
      <p class="bnrsum"><b>${n ? plural(n, 'day') + ' to search' : 'Nothing to search'}</b>${done && !R.again ? ` · ${plural(done, 'day')} already searched, left alone` : ''}${off ? ` · ${plural(off, 'day')} no client is due` : ''}${n ? ` · about ${plural(mins, 'minute')}` : ''}</p>
      ${G.clipped ? `<p class="kmuted">A range can be up to ${PP_NEWS.RANGE_MAX} days, from ${esc(bnShort(L.min))} to yesterday. The dates were moved to fit.</p>` : ''}
      ${done ? `<label class="bnrow"><input type="checkbox" data-act="bnragain" ${R.again ? 'checked' : ''}> Search the days already searched again too (your answers and Entered marks are kept)</label>` : ''}
      <p class="kfaint">Days next to each other are searched together, up to 3 at a time, and each day still gets its own portal rows. You can keep working, and Stop at any time: the days already done stay done. If Google asks for a robot check, it stops and the days left stay to do.</p></div>
    <div class="bnpanf"><span class="sp"></span><button class="btn kbtn" data-act="bnrangex">Cancel</button><button class="btn primary kbtn" id="bnRGo" data-act="bnrgo"${!n || running ? ' disabled' : ''}${running ? ' data-why="A Breaking News search is already running."' : ''}>${KI.search}${n ? 'Search ' + plural(n, 'day') : 'Search'}</button></div></div>`;
}
const bnRangeSet = (f, t) => { const R = BNS.range || (BNS.range = { again: false }); if (f) R.from = f; if (t) R.to = t; render(true); };
Object.assign(ACTS, {
  bnrange: v => { const [f, t] = String(v || '').split('_'); BNS.range = { from: f || '', to: t || f || '', again: false }; render(true); },
  bnrangex: () => { BNS.range = null; render(true); },
  bnrquick: v => { const [f, t] = v.split('_'); bnRangeSet(f, t); },
  bnrfrom: (v, el) => { if (/^\d{4}-\d\d-\d\d$/.test(el.value)) bnRangeSet(el.value, BNS.range && BNS.range.to < el.value ? el.value : 0); },
  bnrto: (v, el) => { if (/^\d{4}-\d\d-\d\d$/.test(el.value)) bnRangeSet(BNS.range && BNS.range.from > el.value ? el.value : 0, el.value); },
  bnragain: (v, el) => { if (BNS.range) BNS.range.again = !!el.checked; render(true); },
  bnrgo: async () => {
    const R = BNS.range; if (!R) return;
    if (await PP_NEWS.runActive()) { toast('A Breaking News search is already running.'); return; }
    BNS.range = null;
    bnGo('day');
    const p = PP_NEWS.runRange(R.from, R.to, { by: 'you', again: R.again, onDay: () => { if (state.shown === 'bn') { bnWatch(); render(true); } } });
    setTimeout(() => { bnWatch(); render(true); }, 300);
    const out = await p;
    if (!out) return;
    if (out.busy) { toast('A Breaking News search is already running.'); return; }
    const left = (out.left || []).length;
    const msg = out.ran.length ? 'Searched ' + plural(out.ran.length, 'day') + ' (' + bnShort(out.ran[0]) + (out.ran.length > 1 ? ' to ' + bnShort(out.ran[out.ran.length - 1]) : '') + '): ' + plural(out.found, 'credited photo') + ' found.' : 'No day was searched.';
    const why = out.why === 'stopped' ? ' Stopped: ' + plural(left, 'day') + ' still to do.' : out.why === 'google' ? ' Google asked for a robot check, so it stopped. ' + plural(left, 'day') + ' still to do, search them later.' : left ? ' ' + plural(left, 'day') + ' still to do.' : '';
    toast(msg + why + (out.ran.length ? ' Open each day on Past days.' : ''));
    if (state.shown === 'bn') bnGo('past');
  },
});

// ---------------------------------------------------------------- Past days tab
async function bnPastTab(days, cls, cfg, y) {
  const list = [];
  const today = new Date();
  for (let i = 1; i <= 31; i++) {
    const day = PP_NEWS.dayStr(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i));
    const d = await PP_NEWS.getDay(day);
    const due = cls.filter(c => PP_NEWS.dueFor(c, day)).length;
    const rows = d ? PP_NEWS.rowsOf(d, cls) : [];
    const arts = d ? Object.values(d.clients || {}).reduce((a, x) => a + (x.arts || []).filter(z => !z.known).length, 0) : 0;
    list.push({ day, d, due, rows, arts });
  }
  const set = `<section class="card bnset" aria-label="Every morning"><div class="kh2">Every morning <span class="sp"></span>${kSwitch('data-act="bnauto"', cfg.auto, 'Search every morning')}</div>
    <div class="bnrow">Search yesterday at <input type="time" data-act="bntime" value="${esc(cfg.time)}" aria-label="Time"> for every client that is on. A day the computer was off is caught up when a PageProof page opens (up to 3 days at a time).</div>
    <label class="bnrow"><input type="checkbox" data-act="bnproofdef" ${cfg.proof ? 'checked' : ''}> When saving photos, also save a proof PDF of the article</label>
    <label class="bnrow"><input type="checkbox" data-act="bnsoondef" ${cfg.soon ? 'checked' : ''}> Search saved photos for copies first, once they are in Google Drive</label>
    <div class="bnrow">Alert to check in with a client after <input type="number" min="0" max="90" class="bnqdays" data-act="bnquietdays" value="${cfg.quietDays}" aria-label="Days with no photo found"> days with no photo found (0 turns it off)</div></section>`;
  const notDone = list.filter(o => o.due && !PP_NEWS.dayDone(o.d));
  // The button starts on the newest stretch of days not searched (like the days you were away).
  const run = [];
  for (const o of list) { const nd = o.due && !PP_NEWS.dayDone(o.d); if (nd) run.push(o.day); else if (run.length && o.due) break; }
  const cmd = `<div class="bncmd"><button class="btn primary kbtn" data-act="bnrange"${run.length ? ` data-v="${run[run.length - 1]}_${run[0]}"` : ''}>${BNI.cal}Search a date range</button><span class="kfaint">${notDone.length ? plural(notDone.length, 'day') + ' in the last month ' + (notDone.length === 1 ? 'is' : 'are') + ' not searched yet.' : 'Every day of the last month is searched.'}</span></div>`;
  return `${cmd}<div class="bngrid"><section class="card bntbl" aria-label="Past days"><table><thead><tr><th>Day</th><th>Searched</th><th>Articles</th><th>Portal rows</th><th></th></tr></thead><tbody>
    ${list.map(o => `<tr><td><b>${esc(bnLong(o.day))}</b></td><td>${o.d ? (PP_NEWS.dayDone(o.d) ? `<span class="bntag new">✓ ${o.d.by === 'auto' ? 'By itself' : 'Done'}</span>` : '<span class="bntag rec">Partly</span>') : o.due ? '<span class="bntag rec">Not searched</span>' : '<span class="kfaint">Not due</span>'}</td>
      <td>${o.d ? o.arts : ''}</td><td>${o.d ? `${o.rows.filter(r => r.entered).length} of ${o.rows.length} entered` : ''}</td>
      <td class="r">${o.d ? `<button class="btn kbtn sm" data-act="bnday" data-v="${o.day}">Open</button>` : ''}${o.due && !PP_NEWS.dayDone(o.d) ? ` <button class="btn kbtn sm" data-act="bnsearch" data-v="${o.day}">${o.d ? 'Search again' : 'Catch up'}</button>` : ''}</td></tr>`).join('')}
    </tbody></table></section><div class="kstack">${set}</div></div>`;
}

// ---------------------------------------------------------------- Stats tab
async function bnStatsTab(cls) {
  const now = new Date(), months = [0, 1, 2].map(i => { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); return PP_NEWS.dayStr(d).slice(0, 7); });
  const m = months.includes(BNS.month) ? BNS.month : months[0];
  const s = await PP_NEWS.stats(m);
  const mname = new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const bars = [['New Image Found', s.new, KC.green], ['New Image-Pool', s.pool, KC.purple], ['Recycled', s.rec, KC.amber], ['No Image Found rows', s.none, KC.grey]];
  const mx = Math.max(1, ...bars.map(b => b[1]));
  const per = Math.round(s.ms / Math.max(1, s.days) / 60000);
  const tiles = `<div class="ktiles2">${[[KC.blue, BNI.news, s.arts, 'Articles with a client\'s credit', plural(s.days, 'day') + ' searched'], [KC.green, BNI.down, s.new + s.pool, 'New photos found', s.rec + ' recycled'], [KC.purple, BNI.fill, s.entered + ' of ' + s.rows, 'Portal rows entered', s.none + ' No Image Found rows'], [KC.amber, KI.clock, per ? plural(per, 'min') : '0 min', 'Search time a day', 'all clients together']]
    .map(([c, i, b, l, t]) => `<div class="card kt2">${kSq(c, i, 40)}<span><b class="num">${esc(String(b))}</b><span class="l">${esc(l)}</span><span class="s">${esc(t)}</span></span></div>`).join('')}</div>`;
  const ways = `<section class="card" aria-label="Where the articles came from"><div class="kh2">Where the articles came from</div>
    ${s.both || s.listOnly ? `<div class="bnkv"><span>Google and the site's own list</span><b>${s.both}</b></div><div class="bnkv"><span>Only the site's own list (before 2 Dec 2026)</span><b>${s.listOnly}</b></div>` : ''}<div class="bnkv"><span>Found by Google</span><b>${s.googleOnly + s.both}</b></div></section>`;
  return `<div class="bncmd"><label class="bndate">${BNI.cal}<span>Month</span><select data-act="bnmonth" aria-label="Month">${months.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${esc(new Date(+x.slice(0, 4), +x.slice(5) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}</option>`).join('')}</select></label></div>${tiles}
    <div class="bngrid"><section class="card" aria-label="${esc(mname)}"><div class="kh2">${esc(mname)} <span class="kfaint">all Breaking News clients</span></div>
      ${bars.map(([l, n, c]) => `<div class="bnbar"><span>${esc(l)}</span><span class="bnbart"><i style="width:${Math.round(n / mx * 100)}%;background:${c}"></i></span><b class="num">${n}</b></div>`).join('')}
      <div class="kh2" style="margin-top:14px">By client</div><table class="bnmini2"><thead><tr><th>Client</th><th>New</th><th>Pool</th><th>Recycled</th><th>No Image Found</th></tr></thead><tbody>
      ${Object.entries(s.clients).sort((a, b) => a[0].localeCompare(b[0])).map(([n, c]) => `<tr><td>${esc(n)}</td><td>${c.new}</td><td>${c.pool}</td><td>${c.rec}</td><td>${c.none}</td></tr>`).join('') || '<tr><td colspan="5" class="kfaint">Nothing searched this month yet.</td></tr>'}</tbody></table></section>
    <div class="kstack">${ways}</div></div>`;
}

// ---------------------------------------------------------------- after drawing: keys and boxes
V.bn.after = () => {
  const enter = (id, act) => { const i = document.getElementById(id); if (i) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ACTS[act](i.dataset.v || '', i); } }); };
  enter('bnAddName', 'bnaddcl'); enter('bnNewSite', 'bnsiteadd'); enter('bnNewWord', 'bnwordadd');
  if (state.shown === 'bn' && !document.getElementById('bnPanel') && !document.getElementById('bnClPanel')) document.body.classList.remove('cpopen');
  const sel = document.querySelector('.bnart.sel'); if (sel && !BNS.scrolled) { sel.scrollIntoView({ block: 'nearest' }); BNS.scrolled = true; }
};
document.addEventListener('keydown', e => {
  if (state.shown !== 'bn' || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
  if (e.key === 'Escape') { if (BNS.range) { BNS.range = null; render(true); } else if (BNS.pick) { BNS.pick = null; render(true); } else if (routeArg('open')) ACTS.bnclose(); else if (routeArg('client')) ACTS.bnclclose(); return; }
  if (!routeArg('open')) return;
  const k = e.key.toLowerCase();
  const map = { n: 'new', p: 'pool', r: 'rec', x: 'no' };
  if (map[k]) { e.preventDefault(); ACTS.bnallpics(map[k]); }
  else if (k === 'j' || k === 'k') { e.preventDefault(); ACTS.bnnext(k === 'j' ? 1 : -1); }
});

// ---------------------------------------------------------------- actions
async function bnEditArt(key, fn) {
  const day = state.bnDay, d = await PP_NEWS.getDay(day); if (!d) return null;
  const [n, ...rest] = key.split('|'), k = rest.join('|');
  const a = ((d.clients[n] || {}).arts || []).find(x => x.key === k); if (!a) return null;
  fn(a, d, n); await PP_NEWS.putDay(d); return a;
}
const bnBlob = async url => { const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined }); if (!r.ok) throw new Error('answered ' + r.status); return r.blob(); };
// The firm's files are .jpg: a picture in another format is redrawn as a JPEG.
async function bnJpeg(blob) {
  if (/jpe?g/i.test(blob.type || '')) return blob;
  const b = await createImageBitmap(blob);
  // White behind see-through parts (a see-through PNG used to turn black as a JPEG).
  const c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0); b.close && b.close();
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
}
const bnSafe = s => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Client';
Object.assign(ACTS, {
  bnquietdays: async (v, el) => { const n = Math.max(0, Math.min(90, Math.round(+el.value || 0))); const c = await PP_NEWS.cfg(); c.quietDays = n; await PP_NEWS.setCfg(c); toast(n ? 'Alert after ' + plural(n, 'day') + ' with no photo found.' : 'The check-in alert is off.'); },
  bncheckin: async v => {
    const who = (typeof getName === 'function' ? await getName().catch(() => '') : '') || '';
    const d = document.createElement('dialog');
    d.className = 'kt-modal';
    d.innerHTML = `<form method="dialog"><h2>Checked in with ${esc(v)}</h2><div class="s">The Breaking News alert for them starts counting again from today.</div>
      <label class="l" for="bnCkNote">Note (optional)</label><textarea id="bnCkNote" maxlength="300" placeholder="For example: emailed, they're on holiday until the 15th"></textarea>
      <div class="who">Saved as <b>${esc(who || 'Someone')}</b>, today.${who ? '' : ' Add your name in Settings › General.'}</div>
      <div class="foot"><button class="btn ghost" value="cancel">Cancel</button><button class="btn primary" id="bnCkSave" value="save">Save</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('keydown', e => e.stopPropagation());
    d.addEventListener('close', () => d.remove());
    d.showModal();
    d.querySelector('#bnCkSave').onclick = async e => {
      e.preventDefault();
      const at = await PP_NEWS.checkIn(v, who || 'Someone', d.querySelector('#bnCkNote').value.trim());
      d.close();
      await render(true);
      toast('Saved. ' + v + ' is off the check-in list for now.', async () => { await PP_NEWS.undoCheckIn(v, at); render(true); });
    };
  },
  bntab: v => { BNS.how = false; bnGo(BN_TABS.includes(v) ? v : 'day', { day: routeArg('day') }); },
  bnhow: () => { BNS.how = !BNS.how; render(true); },
  bnpickday: (v, el) => bnGo(state.bnTab, { day: el.value }),
  bnday: v => { BNS.scrolled = false; bnGo('day', { day: v === PP_NEWS.yesterday() ? '' : v }); },
  bnmonth: (v, el) => { BNS.month = el.value; render(true); },
  bnrowsshow: v => { BNS.rowsShow = v; render(true); },
  bnsearch: async v => {
    const day = v || PP_NEWS.yesterday();
    if (await PP_NEWS.runActive()) { toast('A Breaking News search is already running.'); return; }
    bnGo('day', { day: day === PP_NEWS.yesterday() ? '' : day });
    const p = PP_NEWS.runDay(day, { by: 'you' });
    setTimeout(() => { bnWatch(); render(true); }, 300);
    const r = await p;
    if (r && r.why === 'none') toast('No client is due that day. Add news sites on the Clients tab.');
    if (r && r.why === 'resting') toast('Google is resting after a robot check until ' + kClock(r.until) + '. Nothing was searched; it searches this day by itself at ' + kClock(r.retryAt) + '. Press Try anyway to search now.');
    render(true);
  },
  // Try anyway (Ben, 2026-12-04): search while Google rests; a robot check opens for you to answer.
  bntry: async v => {
    const day = v || PP_NEWS.yesterday();
    if (await PP_NEWS.runActive()) { toast('A Breaking News search is already running.'); return; }
    bnGo('day', { day: day === PP_NEWS.yesterday() ? '' : day });
    const p = PP_NEWS.runDay(day, { by: 'you', force: true });
    setTimeout(() => { bnWatch(); render(true); }, 300);
    const r = await p;
    if (r && r.robot) toast('Google still wants a robot check answered. It searches by itself after its rest, or press Try anyway again.');
    render(true);
  },
  bnone: async v => {
    if (await PP_NEWS.runActive()) { toast('A Breaking News search is already running.'); return; }
    bnGo('day');
    const p = PP_NEWS.runDay(PP_NEWS.yesterday(), { by: 'you', one: v });
    setTimeout(() => { bnWatch(); render(true); }, 300);
    const r = await p;
    if (r && r.why === 'resting') toast('Google is resting after a robot check until ' + kClock(r.until) + '. Try this client again after that.');
    render(true);
  },
  bnstop: async () => { await PP_NEWS.stop(); render(true); },
  bnopen: v => { BNS.scrolled = true; bnGo('day', { day: routeArg('day'), open: v }); },
  bnclose: () => bnGo('day', { day: routeArg('day') }),
  bnnext: async dir => {
    const d = await PP_NEWS.getDay(state.bnDay); if (!d) return;
    const keys = Object.keys(d.clients).sort((a, b) => a.localeCompare(b)).flatMap(n => (d.clients[n].arts || []).map(a => n + '|' + a.key));
    const i = keys.indexOf(routeArg('open')), j = Math.max(0, Math.min(keys.length - 1, i + dir));
    if (keys[j]) { BNS.scrolled = false; bnGo('day', { day: routeArg('day'), open: keys[j] }); }
  },
  bnpic: async v => {
    const [i, st] = String(v).split(':');
    await bnEditArt(routeArg('open'), (a, d, n) => { const p = a.pics[+i]; if (!p) return; p.status = st;
      const cl = (BNS.cls || []).find(c => c.name === n);
      const base = (p.file || '').replace(/^[\d.]+_(POOL_)?/, '').replace(/_[^_]*\.jpg$/i, '');
      p.file = PP_NEWS.fileName(d.day, base || a.subject, cl ? cl.last : PP_NEWS.lastOf(n), st === 'pool');
      if (a.status === 'look') a.status = 'seen'; });
    render(true);
  },
  bnallpics: async st => { await bnEditArt(routeArg('open'), (a, d, n) => { const cl = (BNS.cls || []).find(c => c.name === n); for (const p of a.pics) { p.status = st; p.file = PP_NEWS.fileName(d.day, (p.file || '').replace(/^[\d.]+_(POOL_)?/, '').replace(/_[^_]*\.jpg$/i, '') || a.subject, cl ? cl.last : PP_NEWS.lastOf(n), st === 'pool'); } a.status = st === 'no' ? 'skip' : 'seen'; }); render(true); },
  bnfile: async (v, el) => { let f = el.value.trim(); if (f && !/\.jpe?g$/i.test(f)) f += '.jpg'; await bnEditArt(routeArg('open'), a => { if (a.pics[+v]) a.pics[+v].file = f.replace(/[\\/:*?"<>|]+/g, '_'); }); },
  bndesc: async (v, el) => { await bnEditArt(routeArg('open'), a => { if (a.pics[+v]) a.pics[+v].desc = el.value.trim().slice(0, 300); }); },
  bnskip: async v => { await bnEditArt(v, a => { a.status = a.status === 'skip' ? 'seen' : 'skip'; }); render(true); },
  bnsave: async (v, el) => {
    const proof = (document.getElementById('bnProofOn') || {}).checked !== false, soon = (document.getElementById('bnSoonOn') || {}).checked !== false;
    const d = await PP_NEWS.getDay(state.bnDay); if (!d) return;
    const [n, ...rest] = v.split('|'), k = rest.join('|');
    const a = ((d.clients[n] || {}).arts || []).find(x => x.key === k); if (!a) return;
    const folder = 'PageProof/Breaking News/' + bnSafe(n) + '/' + PP_NEWS.dots(d.day) + '/';
    if (el) el.disabled = true;
    let saved = 0, failed = 0; const names = [];
    for (const p of a.pics.filter(x => x.status !== 'no')) {
      try {
        const blob = await bnJpeg(await bnBlob(p.img));
        const href = URL.createObjectURL(blob);
        await api.downloads.download({ url: href, filename: folder + p.file, saveAs: false, conflictAction: 'uniquify' });
        setTimeout(() => URL.revokeObjectURL(href), 120000);
        saved++; names.push(p.file);
      } catch (e) { failed++; console.warn('PageProof Breaking News save:', e); }
    }
    if (soon && names.length) { await PP_NEWS.searchSoon(names); try { FC.queueDirty && FC.queueDirty(); } catch (e) { /* rebuilt later */ } }
    await bnEditArt(v, x => { x.saved = saved; x.savedAt = Date.now(); if (x.status === 'look') x.status = 'seen'; });
    const c = await PP_NEWS.cfg(); if (c.proof !== proof || c.soon !== soon) { c.proof = proof; c.soon = soon; await PP_NEWS.setCfg(c); }
    toast(saved ? plural(saved, 'photo') + ' saved to Downloads › PageProof › Breaking News' + (failed ? '. ' + failed + ' could not be downloaded: open the article and save it by hand.' : '.') : 'The photos could not be downloaded. Open the article and save them by hand.');
    if (proof) {
      const slug = (() => { try { return new URL(a.url).pathname.split('/').filter(Boolean).pop() || 'article'; } catch (e) { return 'article'; } })().replace(/[^A-Za-z0-9-]+/g, '-').slice(0, 60);
      const path = folder + PP_NEWS.dots(d.day) + '_' + bnSafe(a.site).replace(/\s/g, '') + '_' + slug + '.pdf';
      api.runtime.sendMessage({ type: 'bnProof', url: a.url, path }).then(async r => { if (r && r.ok) { await bnEditArt(v, x => { x.proof = Date.now(); }); if (state.shown === 'bn') render(true); } else toast('The proof PDF could not be made: ' + ((r && r.error) || 'no answer') + '.'); }).catch(() => {});
      toast('Making the proof PDF: the article opens for a moment, then closes by itself.');
    }
    render(true);
  },
  bncopy: async v => { try { await navigator.clipboard.writeText(v); toast('Copied: ' + (v.length > 60 ? v.slice(0, 60) + '…' : v)); } catch (e) { toast('Copy did not work here. Select the text and copy it.'); } },
  bnentered: async (v, el) => { await PP_NEWS.markEntered(state.bnDay, v, el.dataset.on === '1'); render(true); },
  bncsv: async v => {
    const d = await PP_NEWS.getDay(v); if (!d) return;
    const blob = new Blob(['\ufeff' + PP_NEWS.csv(PP_NEWS.rowsOf(d, await PP_NEWS.clients()))], { type: 'text/csv' });
    const href = URL.createObjectURL(blob);
    await api.downloads.download({ url: href, filename: 'PageProof/Breaking News/Portal rows ' + PP_NEWS.dots(v) + '.csv', saveAs: false, conflictAction: 'uniquify' });
    setTimeout(() => URL.revokeObjectURL(href), 60000);
    toast('Saved to Downloads › PageProof › Breaking News.');
  },
  // Fill the portal for me: pick the portal's tab, then PageProof's small box opens on it.
  bnfill: async v => {
    const c = await PP_NEWS.cfg();
    const me = await api.tabs.getCurrent().catch(() => null);
    const tabs = (await api.tabs.query({})).filter(t => /^https?:/.test(t.url || '') && (!me || t.id !== me.id)).map(t => ({ id: t.id, title: t.title || '', host: bnHost(t.url), mine: !!c.portalHost && bnHost(t.url) === c.portalHost }));
    tabs.sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0));
    BNS.pick = { day: v, tabs }; render(true);
  },
  bnpickx: () => { BNS.pick = null; render(true); },
  bnpicktab: async v => {
    const pick = BNS.pick; BNS.pick = null;
    const tab = await api.tabs.get(+v).catch(() => null);
    if (!tab || !pick) { render(true); return; }
    const d = await PP_NEWS.getDay(pick.day);
    const rows = PP_NEWS.rowsOf(d, await PP_NEWS.clients()).filter(r => !r.entered);
    const c = await PP_NEWS.cfg(); c.portalHost = bnHost(tab.url); await PP_NEWS.setCfg(c);
    await api.storage.local.set({ bnFill: { day: pick.day, rows, at: Date.now() } });
    try {
      await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['bnfill.js'] });
      await api.tabs.update(tab.id, { active: true }); if (api.windows) await api.windows.update(tab.windowId, { focused: true }).catch(() => {});
    } catch (e) { toast('PageProof could not open its box on that tab: ' + (e.message || e)); }
    render(true);
  },
  // Clients
  bnaddcl: async () => { const i = document.getElementById('bnAddName'); const n = i && i.value.trim(); if (!n) { toast('Type a client name first.'); return; } await PP_NEWS.addClient(n); bnGo('clients', { client: n }); },
  bnclopen: v => bnGo('clients', { client: v }),
  bnclclose: () => bnGo('clients'),
  bnclon: async (v, el) => { await PP_NEWS.updClient(v, x => { x.on = !!el.checked; }); render(true); },
  bnclweek: async (v, el) => { await PP_NEWS.updClient(v, x => { x.weekdays = !!el.checked; }); render(true); },
  bnsiteadd: async v => { const i = document.getElementById('bnNewSite'); const s = PP_NEWS.cleanSite(i && i.value); if (!s || !/\./.test(s)) { toast('Type a site like nypost.com.'); return; } await PP_NEWS.updClient(v, x => { x.sites = [...new Set([...(x.sites || []), s])]; }); render(true); },
  bnsitedel: async (v, el) => { await PP_NEWS.updClient(v, x => { x.sites = (x.sites || []).filter(s => s !== el.dataset.s); }); render(true); },
  bnwordadd: async v => { const i = document.getElementById('bnNewWord'); const w = (i && i.value || '').trim().replace(/^["“]|["”]$/g, ''); if (w.length < 3) { toast('Type the credit as it is printed.'); return; } await PP_NEWS.updClient(v, x => { x.words = [...new Set([...(x.words || []), w])].slice(0, 10); }); render(true); },
  bnworddel: async (v, el) => { await PP_NEWS.updClient(v, x => { x.words = (x.words || []).filter(w => w !== el.dataset.w); }); render(true); },
  bnsugadd: async (v, el) => { await PP_NEWS.updClient(v, x => { x.words = [...new Set([...(x.words || []), el.dataset.w])].slice(0, 10); if (x.suggest) delete x.suggest[el.dataset.w]; }); render(true); },
  bnsugno: async (v, el) => { await PP_NEWS.updClient(v, x => { x.no = [...new Set([...(x.no || []), el.dataset.w])]; if (x.suggest) delete x.suggest[el.dataset.w]; }); render(true); },
  bnlast: async (v, el) => { await PP_NEWS.updClient(v, x => { x.last = el.value.replace(/[^A-Za-z0-9-]/g, '').slice(0, 40); }); render(true); },
  bnportalno: async (v, el) => { await PP_NEWS.updClient(v, x => { x.portalNo = el.value.trim().slice(0, 20); }); },
  bnwho: async (v, el) => { await PP_NEWS.updClient(v, x => { x.who = el.value.trim().slice(0, 40); }); },
  bncldrop: async v => { await PP_NEWS.dropClient(v); toast(v + ' is off Breaking News. Their past days stay.'); bnGo('clients'); },
  bnexport: async (v, el) => {
    const f = el.files && el.files[0]; if (!f) return;
    try {
      if (typeof XLSX === 'undefined') await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.append(s); });
      const wb = XLSX.read(new Uint8Array(await f.arrayBuffer()), { type: 'array', cellDates: true });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      const got = PP_NEWS.learn(rows);
      if (!got.cols.url) { toast('This file has no "URL Found" column. Use the Export button on the portal\'s BN URLS tab.'); return; }
      const cls = await PP_NEWS.clients();
      const fn = f.name.toLowerCase();
      const guess = (cls.find(c => fn.includes(c.name.toLowerCase())) || cls.find(c => c.last.length > 3 && fn.includes(c.last.toLowerCase())) || {}).name || routeArg('client') || '';
      BNS.learn = { got, file: f.name, guess };
      bnLearnBox();
    } catch (e) { toast('That file could not be read: ' + (e.message || e)); }
    el.value = '';
  },
  bnlearnok: async () => {
    const L = BNS.learn; if (!L) return;
    const sel = document.getElementById('bnLearnWho'), name = (sel && sel.value.trim()) || '';
    if (!name) { toast('Pick or type the client this file is for.'); return; }
    await PP_NEWS.addClient(name); await PP_NEWS.applyLearn(name, L.got);
    BNS.learn = null; document.getElementById('bnLearn')?.remove();
    toast('Learned from ' + L.got.rows.toLocaleString() + ' rows for ' + name + '.');
    bnGo('clients', { client: name });
  },
  bnlearnx: () => { BNS.learn = null; document.getElementById('bnLearn')?.remove(); },
  // Past days settings
  bnback: async v => { await PP_BACK.setOn(v === '1'); toast(v === '1' ? 'The look back carries on.' : 'The look back is paused.'); render(true); },
  bnauto: async (v, el) => { const c = await PP_NEWS.cfg(); c.auto = !!el.checked; await PP_NEWS.setCfg(c); render(true); },
  bntime: async (v, el) => { if (!/^\d\d:\d\d$/.test(el.value)) return; const c = await PP_NEWS.cfg(); c.time = el.value; await PP_NEWS.setCfg(c); toast('Every morning at ' + bnTime(el.value) + '.'); },
  bnproofdef: async (v, el) => { const c = await PP_NEWS.cfg(); c.proof = !!el.checked; await PP_NEWS.setCfg(c); },
  bnsoondef: async (v, el) => { const c = await PP_NEWS.cfg(); c.soon = !!el.checked; await PP_NEWS.setCfg(c); },
});
// Learn from a portal export: what the file holds, and which client it is for.
async function bnLearnBox() {
  const L = BNS.learn; if (!L) return;
  document.getElementById('bnLearn')?.remove();
  const names = [...new Set([...(await PP_NEWS.clients()).map(c => c.name), ...(await FC.DB.all('clients')).map(c => c.name)])].sort((a, b) => a.localeCompare(b));
  const g = L.got;
  const box = document.createElement('div'); box.id = 'bnLearn';
  box.innerHTML = `<div class="bnscrim" data-act="bnlearnx"></div><div class="bnmodal" role="dialog" aria-label="Learn from a portal export"><div class="bnpanh">${kSq(KC.blue, BNI.down, 36)}<div class="kn1"><b>Learn from a portal export</b><span class="kfaint">${esc(L.file)} · ${g.rows.toLocaleString()} rows</span></div><button class="kx" data-act="bnlearnx" aria-label="Close">${BNI.x}</button></div>
    <div class="bnpanb"><div class="bnlearn"><div><b>${g.sites.length}</b><span>${g.sites.length === 1 ? 'news site' : 'news sites'}: ${esc(g.sites.slice(0, 4).map(([h, n]) => h + ' (' + n + ')').join(', '))}</span></div><div><b>${Object.keys(g.known).length.toLocaleString()}</b><span>articles already entered. Searches leave them out.</span></div><div><b>${g.last ? esc(bnShort(g.last)) : '-'}</b><span>newest Search Date entered</span></div></div>
      <label class="bnfield"><span>This file is for</span><input id="bnLearnWho" list="bnLearnList" value="${esc(L.guess)}" placeholder="Client name"><datalist id="bnLearnList">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
      <p class="kmuted">Only the article addresses, dates and sites are kept, inside PageProof. The file itself is not changed.</p></div>
    <div class="bnpanf"><span class="sp"></span><button class="btn kbtn" data-act="bnlearnx">Cancel</button><button class="btn primary kbtn" data-act="bnlearnok">Use this</button></div></div>`;
  document.body.append(box);
}

// ---------------------------------------------------------------- the morning run, from any PageProof page
(async () => {
  try {
    api.runtime.onMessage.addListener(msg => { if (msg && msg.type === 'bnAutoRun') PP_NEWS.autoRun('auto').then(() => { if (state.shown === 'bn') render(true); }).catch(e => console.warn('PageProof Breaking News:', e)); });
  } catch (e) { /* no messages here */ }
  setTimeout(async () => {
    try {
      // A search a closed or refreshed page left part way is carried on first (2026-12-28).
      const going = PP_NEWS.resume();
      setTimeout(() => { if (state.shown === 'bn' && PP_NEWS.live() && !PP_NEWS.live().end) { bnWatch(); render(true); } }, 500);
      if (await going && state.shown === 'bn') render(true);
      if (/[?&]auto=1/.test(location.hash) || await PP_NEWS.autoDue()) {
        const r = PP_NEWS.autoRun('auto');
        setTimeout(() => { if (state.shown === 'bn') { bnWatch(); render(true); } }, 500);
        await r; if (state.shown === 'bn') render(true);
      }
    } catch (e) { console.warn('PageProof Breaking News morning run:', e); }
  }, 8000);
})();

// ---------------------------------------------------------------- Home: what to do now
(() => {
  if (typeof homeFinds !== 'function') return;
  const before = homeFinds;
  // eslint-disable-next-line no-global-assign
  homeFinds = async function () {
    const r = await before.apply(this, arguments);
    try {
      const cls = await PP_NEWS.clients();
      if (!cls.some(c => c.on && c.sites.length)) return r;
      const y = PP_NEWS.yesterday(), d = await PP_NEWS.getDay(y), miss = (await PP_NEWS.missing()).filter(x => x !== y);
      let job = null;
      const chips = (list) => list.length ? '<span class="hchips">' + list.join('') + '</span>' : '';
      if (d) {
        const rows = PP_NEWS.rowsOf(d, cls), left = rows.filter(x => !x.entered);
        const look = Object.entries(d.clients || {}).map(([n, x]) => [n, (x.arts || []).filter(a => a.status === 'look' && !a.known).length]).filter(([, k]) => k);
        const nLook = look.reduce((a, [, k]) => a + k, 0);
        if (nLook || left.length) job = { lvl: 'warn', id: 'jobBN', icon: 'find',
          title: nLook ? 'Breaking News for ' + esc(bnShort(y)) + ': ' + plural(nLook, 'article') + ' to look at' : 'Breaking News for ' + esc(bnShort(y)) + ': ' + plural(left.length, 'portal row') + ' to enter',
          sub: (d.by === 'auto' ? 'Searched by itself at ' + esc(kClock(d.end)) + '. ' : '') + plural(rows.length, 'portal row') + ', ' + left.length + ' still to enter.' + (miss.length ? ' ' + esc(bnShort(miss[0])) + ' was never searched.' : '') + chips(look.slice(0, 4).map(([n, k]) => `<a class="hchip" href="#bn">${esc(n)} <b>${k}</b></a>`)),
          btn: { href: nLook ? '#bn' : '#bn?tab=rows', label: nLook ? 'Look at them' : 'Portal rows', main: 1 } };
      } else if ((await PP_NEWS.missing()).length > 1) {
        // Date range (2026-12-03): back after days off, search them all at once.
        const all = await PP_NEWS.missing();
        job = { lvl: 'warn', id: 'jobBN', icon: 'find', title: 'Breaking News: ' + plural(all.length, 'day') + ' not searched yet', sub: esc(bnShort(all[0])) + ' to ' + esc(bnShort(all[all.length - 1])) + '. Search them all at once: each day gets its own portal rows.', btn: { href: '#bn?range=' + all[0] + '_' + all[all.length - 1], label: 'Search ' + plural(all.length, 'day'), main: 1 } };
      } else if (miss.length || await PP_NEWS.autoDue()) {
        job = { lvl: 'warn', id: 'jobBN', icon: 'find', title: 'Breaking News: ' + esc(bnShort(y)) + ' is not searched yet', sub: 'It runs by itself every morning while a PageProof page or the browser is open. Press Search to run it now.', btn: { href: '#bn', label: 'Breaking News', main: 1 } };
      }
      if (job) { const at = r.jobs.findIndex(j => j.lvl !== 'bad'); if (at < 0) r.jobs.push(job); else r.jobs.splice(at, 0, job); }
      // Ben 2026-12-03: a client with no photo found for over 7 days, time to check in.
      const Q = await PP_NEWS.quiet();
      if (Q.quiet.length) {
        const n = Q.quiet.length;
        const qj = { lvl: 'warn', id: 'jobBNQuiet', icon: 'chat',
          title: 'Breaking News: ' + plural(n, 'client has', 'clients have') + ' had no photo found for over ' + plural(Q.lim, 'day'),
          sub: 'Time to check in with them. Once you have, press Checked in on the Breaking News Clients tab.' + chips(Q.quiet.slice(0, 8).map(x => `<a class="hchip" href="#bn?tab=clients&client=${encodeURIComponent(x.name)}">${esc(x.name)} <b>${plural(x.days, 'day')}</b></a>`)) + (n > 8 ? `<span class="kfaint"> and ${n - 8} more</span>` : ''),
          btn: { href: '#bn?tab=clients', label: 'See who' } };
        const at = r.jobs.findIndex(j => j.id === 'jobBN');
        r.jobs.splice(at < 0 ? r.jobs.length : at + 1, 0, qj);
      }
    } catch (e) { console.warn('PageProof Home Breaking News:', e); }
    return r;
  };
})();
