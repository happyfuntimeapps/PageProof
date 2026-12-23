// Keep in touch (2026-12-02, Ben's picks 1-9, 11, 12, 14-17): clients you pick are watched for
// new work. A watched client whose newest photo was PUBLISHED more than a month ago (the date at
// the start of the file name, then the folder name) "goes quiet": Home says so, a side panel lists
// them, and once a month Home turns it into a check-in. Reached out / Snooze are saved with your
// name and shared with the team through the team lists file (pp-backup.js), never in Drive.
//
// Everything is worked out from the photo list PageProof already keeps (FC.DB photos). Nothing
// extra is read from Google Drive: the hourly look includes watched clients (fc-store.js).
//
// Stored in chrome.storage.local:
//   ppTouch      { clients: { name: { on, days, since, contact: { who, email, phone }, at } },
//                  checks: [{ id, client, by, how, note, kind, at, until, why, newest }], set: {...} }
//   ppTouchTeam  the same, merged from everyone's team file (pp-backup.js)
//   ppTouchSeen  { name: { q, nw } } last state, to notice "sent new work" / "went quiet"
//   ppTouchEv    [{ at, kind: 'back' | 'quiet', client, n, newest, after }] for While you were away
//   ppTouchCount { n, w, at } for the toolbar pop-up
const PP_TOUCH = (() => {
  const DAY = 864e5;
  const MSG = 'Hi {name}, hope all is well! We haven\'t seen any new photos from you since {date}. Do you have new work we should be watching for you? Add it to your Registered images folder whenever you\'re ready. Thanks!';
  const DEF = { days: 31, day: 1, nodate: true, rhythm: false, msg: MSG, talk: 30 };   // talk: monthly check-in also lists clients nobody spoke with for this many days (0 = off)
  const HOW = { email: ['Email', 'emailed'], call: ['Call', 'called'], text: ['Text', 'texted'], other: ['Other', 'reached out to'] };
  const ICON = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/><path d="M5.5 6.5h5M5.5 8.5h3"/></svg>';
  const COPY = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="8" height="9" rx="1"/><path d="M3 11V3a1 1 0 0 1 1-1h6"/></svg>';
  const short = d => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const md = d => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const dots = d => { const x = new Date(d); return (x.getMonth() + 1) + '.' + x.getDate() + '.' + String(x.getFullYear()).slice(2); };
  const midnight = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const daysSince = t => Math.max(0, Math.floor((midnight() - midnight(t)) / DAY));
  const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const enc = encodeURIComponent;

  // ---------------------------------------------------------------- data
  async function load() {
    const s = await api.storage.local.get(['ppTouch', 'ppTouchTeam']);
    const mine = s.ppTouch || {}, team = s.ppTouchTeam || {};
    const clients = { ...(team.clients || {}) };
    for (const [n, v] of Object.entries(mine.clients || {})) if (!clients[n] || String(v.at || '') >= String(clients[n].at || '')) clients[n] = v;
    const byId = new Map();
    for (const c of team.checks || []) byId.set(c.id, c);
    for (const c of mine.checks || []) byId.set(c.id, c);
    const checks = [...byId.values()].sort((a, b) => String(a.at).localeCompare(String(b.at)));
    return { clients, checks, set: { ...DEF, ...(mine.set || {}) } };
  }
  async function save(fn) {
    const s = (await api.storage.local.get('ppTouch')).ppTouch || {};
    s.clients = s.clients || {}; s.checks = s.checks || []; s.set = s.set || {};
    await fn(s);
    s.checks = s.checks.slice(-2000);
    await api.storage.local.set({ ppTouch: s, ppTouchDirty: true });
    MEMO.clear();
    try { if (typeof PP_SYNC !== 'undefined') PP_SYNC.soon(); } catch (e) { /* shared next time */ }
  }
  async function setClient(name, patch) {
    const D = await load();
    await save(s => { s.clients[name] = { ...(D.clients[name] || {}), ...patch, at: new Date().toISOString() }; });
  }
  async function addCheck(c) { const x = { id: rid(), at: new Date().toISOString(), ...c }; await save(s => { s.checks.push(x); }); return x; }
  async function dropCheck(id) { await save(s => { s.checks = s.checks.filter(c => c.id !== id); }); }
  async function setting(k, v) { await save(s => { s.set[k] = v; }); }

  // The next monthly reminder day after today (or today's, while today is it).
  const reminderOn = (day, from = new Date()) => { const d = new Date(from.getFullYear(), from.getMonth(), Math.min(28, day || 1)); return d; };
  function nextCheckin(day) { const t = new Date(); let d = reminderOn(day, t); if (midnight(d) <= midnight()) d = new Date(t.getFullYear(), t.getMonth() + 1, Math.min(28, day || 1)); return d; }
  // This month's check-in is "on" for a week from the reminder day.
  function checkinNow(day) { const d = reminderOn(day); const k = daysSince(d); return midnight(d) <= midnight() && k < 7 ? d : null; }

  // One client's numbers, from the photos PageProof keeps (cached for 2 minutes).
  const MEMO = new Map();
  let KEEP = Promise.resolve();
  async function stats(name, c, set) {
    // Worked out again after each look for new photos in Drive (or after 2 minutes).
    const scan = (await FC.meta.get('scan').catch(() => null)) || {};
    const key = name + '|' + (c.since || '') + '|' + set.nodate + '|' + (scan.at || '');
    const m = MEMO.get(key);
    if (m && Date.now() - m.t < 120000) return m.v;
    // Speed (2026-12-23): these numbers only change with a new look in the folders or a new day, so
    // they are kept in the browser too. Reading every photo of every watched client held up Home and
    // Clients and photos for seconds on a big library.
    const today = new Date().toDateString();
    await KEEP;
    const had = ((await FC.meta.get('ktStats').catch(() => null)) || {})[name];
    if (had && had.key === key && had.day === today) { MEMO.set(key, { t: Date.now(), v: had.v }); return had.v; }
    const ps = (await FC.DB.by('photos', 'client', name).catch(() => [])).filter(p => !p.gone);
    const since = Date.parse(c.since || '') || 0, now = Date.now(), yearAgo = now - 365 * DAY;
    let best = null, bestP = null, bestFrom = '';
    const shootDays = new Set();
    const t = new Date(), months = [];
    for (let i = 11; i >= 0; i--) { const d = new Date(t.getFullYear(), t.getMonth() - i, 1); months.push({ y: d.getFullYear(), m: d.getMonth(), label: d.toLocaleDateString(undefined, { month: 'short' }), photos: 0, days: new Set() }); }
    const mi = d => months.findIndex(x => x.y === d.getFullYear() && x.m === d.getMonth());
    for (const p of ps) {
      const pd = PP_CHECKS.pubDate(p);
      let d = pd && pd.date, from = pd && pd.from;
      if (!d && set.nodate && since && p.added && p.added >= since) { d = new Date(p.added); from = 'first seen'; }
      if (!d) continue;
      if (!best || d > best) { best = d; bestP = p; bestFrom = from; }
      if (from === 'first seen' || d.getTime() < yearAgo) continue;
      const k = midnight(d.getTime());
      shootDays.add(k);
      const i = mi(d); if (i >= 0) { months[i].photos++; months[i].days.add(k); }
    }
    // Their usual rhythm: the middle gap between days with published work (a celebrity
    // photographer's 300 photos from one night count as one day).
    const sd = [...shootDays].sort((a, b) => a - b), gaps = [];
    for (let i = 1; i < sd.length; i++) gaps.push(Math.round((sd[i] - sd[i - 1]) / DAY));
    gaps.sort((a, b) => a - b);
    const usual = sd.length >= 4 ? Math.max(1, gaps[Math.floor(gaps.length / 2)]) : 0;
    // How many of the 20 newest files (by when they reached Drive) have no date in the name.
    const recent = [...ps].sort((a, b) => (b.added || 0) - (a.added || 0)).slice(0, 20);
    const noDate = recent.filter(p => !PP_CHECKS.pubDate(p)).length;
    const v = { n: ps.length, newest: best ? best.getTime() : 0, photo: bestP, from: bestFrom, usual, shoots: sd.length, noDate, recent: recent.length,
      strip: months.map(x => ({ label: x.label, y: x.y, photos: x.photos, days: x.days.size })) };
    MEMO.set(key, { t: Date.now(), v });
    KEEP = KEEP.then(async () => { const all = (await FC.meta.get('ktStats')) || {}; all[name] = { key, day: today, v }; await FC.meta.set('ktStats', all); }).catch(() => {});   // one at a time
    return v;
  }

  function threshold(c, st, set) {
    const base = +c.days || +set.days || 31;
    return set.rhythm && st.usual ? Math.max(7, Math.min(base, st.usual * 2)) : base;
  }
  let NQ = Promise.resolve();
  // Everything about every watched client, worst first.
  async function all() {
    const D = await load();
    const names = Object.entries(D.clients).filter(([, v]) => v && v.on).map(([n]) => n);
    const known = new Set((await FC.DB.all('clients').catch(() => [])).filter(c => !c.removed).map(c => c.name));
    const rows = [], ci = checkinNow(D.set.day);
    for (const name of names) {
      if (known.size && !known.has(name)) continue;
      const c = D.clients[name], st = await stats(name, c, D.set);
      const days = st.newest ? daysSince(st.newest) : daysSince(Date.parse(c.since || '') || Date.now());
      const thr = threshold(c, st, D.set);
      const quiet = days > thr;
      const mine = D.checks.filter(x => x.client === name);
      const last = [...mine].reverse().find(x => x.kind !== 'start') || null;
      const reached = [...mine].reverse().find(x => x.kind === 'reached') || null;
      // Ben 2026-12-02: once a month, also check in with a client who keeps sending work but
      // nobody has spoken with lately (last Reached out by anyone, else when watching began).
      const spokeAt = reached ? Date.parse(reached.at) : (Date.parse(c.since || '') || Date.now());
      const talk = daysSince(spokeAt);
      const later = last && last.until && Date.parse(last.until) > Date.now() ? last : null;
      const due = !quiet && !!ci && +D.set.talk > 0 && talk >= +D.set.talk;
      const hold = (quiet || due) && later ? later : null;
      const nodate = !st.newest || st.from === 'first seen';
      const lvl = nodate ? 'g' : days > 60 ? 'r' : 'w';
      rows.push({ name, c, st, days, thr, quiet, due, talk, spokeAt, hold, last, reached, nodate, lvl, checks: mine });
    }
    rows.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
    const out = { D, ci, rows, quiet: rows.filter(r => r.quiet && !r.hold), due: rows.filter(r => r.due && !r.hold).sort((a, b) => b.talk - a.talk), held: rows.filter(r => r.hold), fine: rows.filter(r => !r.quiet) };
    NQ = NQ.then(() => notice(out)).catch(e => console.warn('PageProof keep in touch:', e));   // one at a time, so an event is never noted twice
    return out;
  }
  // Notice changes since last time: "sent new work" and "went quiet" (While you were away), and
  // keep the pop-up's number fresh.
  async function notice(A) {
    const g = await api.storage.local.get(['ppTouchSeen', 'ppTouchEv', 'ppTouchCount']);
    const seen = g.ppTouchSeen || {}, ev = g.ppTouchEv || [], now = Date.now(), next = {};
    for (const r of A.rows) {
      const was = seen[r.name];
      next[r.name] = { q: r.quiet, nw: r.st.newest };
      if (!was) continue;
      if (was.q && !r.quiet && r.st.newest > (was.nw || 0)) {
        const ps = (await FC.DB.by('photos', 'client', r.name).catch(() => [])).filter(p => !p.gone);
        const n = ps.filter(p => { const d = PP_CHECKS.pubDate(p); return d && d.date.getTime() > (was.nw || 0); }).length;
        const re = r.reached && Date.parse(r.reached.at) < now ? r.reached : null;
        ev.push({ at: now, kind: 'back', client: r.name, n, newest: r.st.newest, after: re ? { by: re.by, how: re.how, days: Math.max(0, Math.round((now - Date.parse(re.at)) / DAY)) } : null });
      } else if (!was.q && r.quiet) ev.push({ at: now, kind: 'quiet', client: r.name, days: r.days });
    }
    const cnt = { n: A.quiet.length + A.due.length, w: A.rows.length, at: now };
    const old = g.ppTouchCount || {};
    const put = {};
    if (JSON.stringify(next) !== JSON.stringify(seen)) put.ppTouchSeen = next;
    if (ev.length !== (g.ppTouchEv || []).length) put.ppTouchEv = ev.slice(-100);
    if (old.n !== cnt.n || old.w !== cnt.w || now - (old.at || 0) > 3600000) put.ppTouchCount = cnt;
    if (Object.keys(put).length) await api.storage.local.set(put);   // only when something changed
  }
  async function sinceItems(from) {
    const ev = ((await api.storage.local.get('ppTouchEv')).ppTouchEv || []).filter(e => e.at > from);
    return ev.map(e => e.kind === 'back'
      ? ['ok', esc(e.client) + ' sent new work: ' + plural(e.n || 1, 'photo') + ', newest ' + esc(dots(e.newest)) + (e.after ? ' (' + (e.after.days ? plural(e.after.days, 'day') + ' after ' : 'the same day ') + esc(e.after.by || 'someone') + ' ' + (HOW[e.after.how] || HOW.other)[1] + ' them)' : '') + '. Off the quiet list.', '#photos?client=' + enc(e.client)]
      : ['warn', esc(e.client) + ' went quiet (no new work for ' + plural(e.days || 0, 'day') + ')', '#home?touch=1']);
  }

  // ---------------------------------------------------------------- small pieces
  const pill = r => !r.st.newest ? '<span class="kt-pill g">No dates in names</span>' : r.quiet
    ? `<span class="kt-pill ${r.lvl}">${r.nodate && !r.st.newest ? 'No dates in names' : plural(r.days, 'day') + ' quiet'}</span>`
    : `<span class="kt-pill ok">${plural(r.days, 'day')}</span>`;
  const whoDid = x => {
    if (!x) return 'Nobody has reached out yet.';
    const when = md(x.at);
    if (x.kind === 'reached') return `<b>${esc(x.by || 'Someone')} ${x.how === 'other' || !HOW[x.how] ? 'reached out' : HOW[x.how][1]} ${when}</b>` + (x.note ? ' · “' + esc(x.note) + '”' : '');
    if (x.kind === 'away') return `<b>${esc(x.by || 'Someone')}: they're away until ${md(x.until)}</b>` + (x.why ? ' · ' + esc(x.why) : '');
    if (x.kind === 'snooze') return `<b>${esc(x.by || 'Someone')} snoozed it ${when}</b> · back ${md(x.until)}`;
    if (x.kind === 'wake') return `<b>${esc(x.by || 'Someone')} put it back on the list ${when}</b>`;
    return '';
  };
  const bars = (strip, h = 30, w = 8) => { const mx = Math.max(1, ...strip.map(s => s.photos)); return `<span class="kt-bars" aria-hidden="true">${strip.map(s => `<i style="height:${s.photos ? Math.max(3, Math.round(s.photos / mx * h)) : 2}px;width:${w}px" class="${s.photos ? '' : 'z'}"></i>`).join('')}</span>`; };
  const rhythm = r => r.st.usual ? `<div class="kt-rh"><div><b>Usually sends new work every ${plural(r.st.usual, 'day')}.</b> ${r.st.newest ? 'It’s been ' + r.days + (r.days > r.st.usual * 2 ? ', more than ' + Math.floor(r.days / r.st.usual) + ' times longer than usual.' : '.') : ''}<span>Photos published each month, last 12 months</span></div>${bars(r.st.strip)}</div>` : '';
  const contact = c => { const k = c.contact || {}; if (!k.who && !k.email && !k.phone) return ''; return `<div class="kt-contact">${k.who ? `<span class="l">Contact</span><b>${esc(k.who)}</b><span></span>` : ''}${k.email ? `<span class="l">Email</span><span>${esc(k.email)}</span><button class="btn kt-cp" data-act="ktcopy" data-v="${esc(k.email)}">${COPY} Copy</button>` : ''}${k.phone ? `<span class="l">Phone</span><span>${esc(k.phone)}</span><button class="btn kt-cp" data-act="ktcopy" data-v="${esc(k.phone)}">${COPY} Copy</button>` : ''}</div>`; };
  const newest = r => {
    const p = r.st.photo, img = p ? `<img src="${oursImg(p)}" alt="">` : '<span class="kt-noimg"></span>';
    if (!r.st.newest) return `<div class="kt-new">${img}<div><div class="nm">No photo with a date yet</div><div class="ln">None of their files has a date in the name or folder name, and nothing new has arrived since ${short(Date.parse(r.c.since || '') || Date.now())}, when Keep in touch was switched on.</div></div></div>`;
    if (r.st.from === 'first seen') return `<div class="kt-new">${img}<div><div class="nm">${esc(p.name)}</div><div class="ln">No date in the file name or its folder name</div><div class="src">PageProof first saw this file ${short(r.st.newest)} (${plural(r.days, 'day')} ago). That is when it reached Drive, not when it was published.</div></div></div>`;
    return `<div class="kt-new">${img}<div><div class="nm">${esc(p.name)}</div><div class="ln">Newest work, published <b>${short(r.st.newest)}</b></div><div class="src">Date read from ${esc(r.st.from || 'the file name')}</div></div></div>`;
  };
  const noDateWarn = r => r.st.noDate >= 5 ? `<div class="kt-warnbox"><b>${r.st.noDate} of their ${r.st.recent} newest files have no date in the name.</b> PageProof counts those by when it first saw them, so this client still shows up when nothing new arrives.</div>` : '';
  function card(r) {
    const hold = r.hold ? `<div class="kt-hold">${r.hold.kind === 'reached' ? 'Reached out, asking again ' : r.hold.kind === 'away' ? 'Away until ' : 'Snoozed until '}<b>${md(r.hold.until)}</b>${r.hold.why ? ' · ' + esc(r.hold.why) : ''}<button class="btn ghost" data-act="ktwake" data-v="${esc(r.name)}">Put back on the list</button></div>` : '';
    return `<div class="kt-card" data-kt="${esc(r.name)}"><div class="top">${clAv(r.name, 32)}<b>${esc(r.name)}</b>${r.due ? `<span class="days b">No talk for ${plural(r.talk, 'day')}</span>` : `<span class="days ${r.lvl}">${r.nodate && !r.st.newest ? 'Can’t read a date' : plural(r.days, 'day') + ' quiet'}</span>`}</div>
      ${r.due ? `<div class="kt-due">Still sending work, but ${r.reached ? 'nobody has spoken with them since <b>' + md(r.spokeAt) + '</b>' : 'nobody has reached out since watching began (<b>' + md(r.spokeAt) + '</b>)'}. Time for a friendly check-in.</div>` : ''}
      ${newest(r)}${noDateWarn(r)}${rhythm(r)}${contact(r.c)}${hold}<div class="kt-last">${whoDid(r.last)}</div>
      <div class="kt-acts"><button class="btn primary" data-act="ktreach" data-v="${esc(r.name)}">Reached out</button><button class="btn kt-snz" data-act="ktsnooze" data-v="${esc(r.name)}" aria-haspopup="menu">Snooze ▾</button><a class="btn ghost" href="#photos?client=${enc(r.name)}">Open their photos</a></div></div>`;
  }
  const fineRow = r => `<a class="fr" href="#photos?client=${enc(r.name)}">${clAv(r.name, 28)}<b>${esc(r.name)}</b><span class="when">${r.st.newest ? 'newest work ' + esc(dots(r.st.newest)) : 'no dates yet'}</span><span class="${r.thr - r.days <= 7 ? 'soon' : ''}">${plural(r.days, 'day')}${r.thr - r.days <= 7 ? ' · quiet in ' + plural(Math.max(1, r.thr - r.days + 1), 'day') : ''}</span></a>`;

  // ---------------------------------------------------------------- Home
  async function homeJob() {
    const A = await all();
    if (!A.rows.length || !(A.quiet.length + A.due.length)) return null;
    const ci = A.ci, list = [...A.quiet, ...A.due], n = list.length;
    const chips = list.slice(0, 8).map(r => `<a class="hchip kt-chip" href="#home?touch=1" data-act="ktopen" data-v="quiet">${esc(r.name)} <b class="${r.due ? 'b' : r.lvl}">${r.due ? 'no talk ' + plural(r.talk, 'day') : r.nodate && !r.st.newest ? 'no dates in names' : plural(r.days, 'day')}</b></a>`).join('') + (n > 8 ? `<span class="kfaint"> and ${n - 8} more</span>` : '');
    return { lvl: 'warn', id: 'jobQuiet', icon: 'chat',
      title: ci ? `${ci.toLocaleDateString(undefined, { month: 'long' })} check-in: ${plural(n, 'client')} to reach out to` : `${plural(n, 'client has', 'clients have')} gone quiet`,
      sub: (ci ? `Your monthly reminder (day ${A.D.set.day} of each month). ${A.quiet.length ? plural(A.quiet.length, 'has', 'have') + ' gone quiet' : ''}${A.quiet.length && A.due.length ? ', and ' : ''}${A.due.length ? plural(A.due.length, 'is', 'are') + ' still sending work but nobody has spoken with them for over ' + plural(+A.D.set.talk, 'day') : ''}. Reach out, then press Reached out so your team knows.` : `No new work in their Registered images for over ${plural(A.D.set.days, 'day')}. Time to check in.`) + `<span class="hchips">${chips}</span>`,
      btn: { act: 'ktopen', v: 'quiet', label: 'See who' } };
  }
  async function panel() {
    const tab = state.ktOpen;
    if (!tab) return '';
    const A = await all();
    const T = [['quiet', A.ci ? 'To reach out' : 'Gone quiet', A.quiet.length + A.due.length], ['held', 'Snoozed', A.held.length], ['all', 'All watched', A.rows.length], ['hist', 'History', '']];
    let body = '';
    if (!A.rows.length) body = `<div class="kt-empty">${ICON}<b>No clients are watched yet</b><span>Switch on <b>Keep in touch</b> on a client’s page, or tick clients in Clients and photos and press Keep in touch.</span><a class="btn" href="#clients">Clients and photos</a></div>`;
    else if (tab === 'quiet') body = (A.quiet.map(card).join('') || (A.due.length ? '' : `<div class="kt-empty">${ICON}<b>Nobody has gone quiet</b><span>Every watched client sent new work in the last ${plural(A.D.set.days, 'day')}.</span></div>`))
      + (A.due.length ? `<h3 class="kt-sec">Time for a check-in (${A.due.length})<span>Still sending work, but nobody has spoken with them for over ${plural(+A.D.set.talk, 'day')}</span></h3>` + A.due.map(card).join('') : '')
      + (A.fine.length ? `<div class="kt-fine"><h3>Doing fine (${A.fine.length})</h3>${A.fine.map(fineRow).join('')}</div>` : '');
    else if (tab === 'held') body = A.held.map(card).join('') || `<div class="kt-empty">${ICON}<b>Nothing snoozed</b><span>Clients you reached out to or snoozed wait here until their date comes.</span></div>`;
    else if (tab === 'all') body = `<div class="kt-all">${A.rows.map(r => `<a class="fr" href="#photos?client=${enc(r.name)}">${clAv(r.name, 28)}<b>${esc(r.name)}</b><span class="when">${r.st.newest ? 'newest ' + esc(dots(r.st.newest)) : 'no dates yet'}${r.st.usual ? ' · usually every ' + plural(r.st.usual, 'day') : ''}</span>${pill(r)}</a>`).join('')}</div>`;
    else {
      const ev = (await api.storage.local.get('ppTouchEv')).ppTouchEv || [];
      const items = [...A.D.checks.filter(c => c.kind !== 'start').map(c => [Date.parse(c.at), `<b>${esc(c.client)}</b> · ${whoDid(c)}`]),
        ...ev.map(e => [e.at, e.kind === 'back' ? `<b>${esc(e.client)}</b> · sent new work (${plural(e.n || 1, 'photo')}, newest ${esc(dots(e.newest))})` : `<b>${esc(e.client)}</b> · went quiet`])].sort((a, b) => b[0] - a[0]).slice(0, 200);
      body = items.length ? `<div class="kt-histlist">${items.map(([t, h]) => `<div class="e"><span class="t">${esc(short(t))}</span><span>${h}</span></div>`).join('')}</div>` : `<div class="kt-empty">${ICON}<b>No check-ins yet</b><span>Every Reached out and Snooze is kept here, from everyone on the team.</span></div>`;
    }
    return `<div class="kt-scrim" data-act="ktclose"></div><aside class="kt-panel" id="ktPanel" role="dialog" aria-label="Keep in touch">
      <div class="kt-ph"><span class="kt-sq">${ICON}</span><div><h2>Keep in touch</h2><div class="s">${plural(A.rows.length, 'client')} watched · quiet means no new work for over ${plural(A.D.set.days, 'day')}${A.D.set.rhythm ? ' (or twice their usual gap)' : ''}</div></div><button class="x" data-act="ktclose" aria-label="Close" title="Close">✕</button></div>
      <div class="kt-seg" role="tablist">${T.map(([k, l, n]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-act="ktopen" data-v="${k}">${l}${n !== '' ? ' <span>' + n + '</span>' : ''}</button>`).join('')}</div>
      <div class="kt-body">${body}</div></aside>`;
  }

  // ---------------------------------------------------------------- Reached out, Snooze, Contact
  function dialog(html, wide) {
    const d = document.createElement('dialog');
    d.className = 'kt-modal'; if (wide) d.style.width = 'min(620px,94vw)';
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('keydown', e => e.stopPropagation());
    d.addEventListener('close', () => d.remove());
    d.showModal();
    return d;
  }
  async function reach(name) {
    const A = await all(), r = A.rows.find(x => x.name === name);
    const c = (r && r.c) || {}, who = await getName();
    const fill = () => (A.D.set.msg || MSG).replaceAll('{name}', ((c.contact || {}).who || name).split(' ')[0]).replaceAll('{date}', r && r.st.newest ? md(r.st.newest) : 'a while');
    const d = dialog(`<form method="dialog"><h2>Reached out to ${esc(name)}</h2><div class="s">${r && r.st.newest ? 'Newest work: ' + esc(r.st.photo.name) + ', published ' + short(r.st.newest) + ' (' + plural(r.days, 'day') + ' ago)' : 'No dated work yet'}</div>
      ${contact(c)}
      <label class="l" id="ktHowL">How</label><div class="kt-segi" role="radiogroup" aria-labelledby="ktHowL">${Object.entries(HOW).map(([k, [l]], i) => `<label><input type="radio" name="how" value="${k}"${i ? '' : ' checked'}><span>${l}</span></label>`).join('')}</div>
      <label class="l" for="ktNote">Note (optional)</label><textarea id="ktNote" placeholder="For example: said they'd upload the new set this week"></textarea>
      <label class="l" for="ktAgain">If nothing new arrives, ask again</label><select id="ktAgain">${[14, 30, 45, 60, 90].map(n => `<option value="${n}"${n === 30 ? ' selected' : ''}>In ${n} days (${md(Date.now() + n * DAY)})</option>`).join('')}</select>
      <label class="l">Message to send (optional)</label><div class="kt-msg" id="ktMsg">${esc(fill())}</div>
      <div class="kt-msgb"><button type="button" class="btn" id="ktCopyMsg">${COPY} Copy message</button><span class="kfaint">Change the wording in Settings › General › Keep in touch</span></div>
      <div class="who">Saved as <b>${esc(who || 'Someone')}</b>, today ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. Your team sees it too, so nobody reaches out twice.${who ? '' : ' Add your name in Settings › General.'}</div>
      <div class="foot"><button class="btn ghost" value="cancel">Cancel</button><button class="btn primary" id="ktSave" value="save">Save</button></div></form>`, true);
    d.querySelector('#ktCopyMsg').onclick = () => ntCopy(fill(), 'Message copied');
    d.querySelector('#ktSave').onclick = async e => {
      e.preventDefault();
      const how = (d.querySelector('input[name=how]:checked') || {}).value || 'email', n = +d.querySelector('#ktAgain').value || 30;
      const x = await addCheck({ client: name, by: who || 'Someone', how, note: d.querySelector('#ktNote').value.trim().slice(0, 500), kind: 'reached', until: new Date(midnight() + n * DAY).toISOString(), newest: r && r.st.newest ? new Date(r.st.newest).toISOString() : '' });
      d.close();
      await render(true);
      toast('Saved. ' + name + ' comes back on the list ' + md(x.until) + ' if nothing new arrives.', async () => { await dropCheck(x.id); render(true); });
    };
  }
  async function snooze(name, el) {
    document.querySelectorAll('.kt-menu').forEach(m => m.remove());
    const D = await load(), who = await getName(), nx = nextCheckin(D.set.day), in2 = midnight() + 14 * DAY;
    const m = document.createElement('div');
    m.className = 'kt-menu'; m.setAttribute('role', 'menu');
    m.innerHTML = `<button role="menuitem" data-z="2w">2 weeks<small>Back on ${md(in2)} if nothing new</small></button>
      <button role="menuitem" data-z="next">Until next month’s check-in<small>${nx.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}</small></button>
      <button role="menuitem" data-z="date">Until a date…<small>Pick any day</small></button>
      <div class="kt-zf" data-f="date" hidden><input type="date" min="${new Date(midnight() + DAY).toISOString().slice(0, 10)}" aria-label="Snooze until"><button class="btn primary" data-z="dateok">Snooze</button></div>
      <hr><button role="menuitem" data-z="away">They’re away…<small>Pick when they’re back and add why (holiday, injury, off season)</small></button>
      <div class="kt-zf" data-f="away" hidden><input type="date" min="${new Date(midnight() + DAY).toISOString().slice(0, 10)}" aria-label="Back on"><input type="text" placeholder="Why (optional)" aria-label="Why they're away" maxlength="120"><button class="btn primary" data-z="awayok">Save</button></div>
      <button role="menuitem" data-z="stop">Stop watching this client<small>Turns Keep in touch off for them</small></button>`;
    document.body.appendChild(m);
    const r = el.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(window.innerWidth - 330, r.left)) + 'px';
    m.style.top = (r.bottom + window.scrollY + 6) + 'px';
    const close = () => { m.remove(); document.removeEventListener('mousedown', out, true); };
    const out = e => { if (!m.contains(e.target)) close(); };
    setTimeout(() => document.addEventListener('mousedown', out, true));
    m.addEventListener('keydown', e => { if (e.key === 'Escape') close(); e.stopPropagation(); });
    const put = async (kind, until, why) => {
      const x = await addCheck({ client: name, by: who || 'Someone', kind, until: new Date(until).toISOString(), why: why || '' });
      close(); await render(true);
      toast((kind === 'away' ? name + ' is away. Back on the list ' : name + ' snoozed until ') + md(until) + '.', async () => { await dropCheck(x.id); render(true); });
    };
    m.addEventListener('click', async e => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      e.stopPropagation();
      const z = b.dataset.z;
      if (z === '2w') return put('snooze', in2);
      if (z === 'next') return put('snooze', midnight(nx.getTime()));
      if (z === 'date' || z === 'away') { m.querySelectorAll('.kt-zf').forEach(f => { f.hidden = f.dataset.f !== z; }); const i = m.querySelector(`[data-f="${z}"] input`); if (i) i.focus(); return; }
      if (z === 'dateok' || z === 'awayok') {
        const f = b.parentElement, v = f.querySelector('input[type=date]').value;
        if (!v) return toast('Pick a day first.');
        const t = new Date(v + 'T00:00:00').getTime();
        return put(z === 'awayok' ? 'away' : 'snooze', t, z === 'awayok' ? (f.querySelector('input[type=text]').value || '').trim() : '');
      }
      if (z === 'stop') { close(); return watch([name], false); }
    });
  }
  async function editContact(name) {
    const D = await load(), k = ((D.clients[name] || {}).contact) || {};
    const d = dialog(`<form method="dialog"><h2>Contact for ${esc(name)}</h2><div class="s">Kept in PageProof and shared with your team. Never written to Google Drive.</div>
      <label class="l" for="ktWho">Name</label><input id="ktWho" class="kt-in" value="${esc(k.who || '')}" placeholder="For example, Dana Reyes (photographer)" maxlength="120">
      <label class="l" for="ktEmail">Email</label><input id="ktEmail" class="kt-in" type="email" value="${esc(k.email || '')}" maxlength="160">
      <label class="l" for="ktPhone">Phone</label><input id="ktPhone" class="kt-in" type="tel" value="${esc(k.phone || '')}" maxlength="60">
      <div class="foot"><button class="btn ghost" value="cancel">Cancel</button><button class="btn primary" id="ktCSave" value="save">Save</button></div></form>`);
    d.querySelector('#ktCSave').onclick = async e => {
      e.preventDefault();
      const v = id => d.querySelector(id).value.trim();
      await setClient(name, { contact: { who: v('#ktWho'), email: v('#ktEmail'), phone: v('#ktPhone') } });
      d.close(); render(true); toast('Contact saved.');
    };
  }
  async function watch(names, on) {
    const D = await load(), before = names.map(n => [n, D.clients[n] ? { ...D.clients[n] } : null]);
    const now = new Date().toISOString();
    await save(s => { for (const n of names) { const c = { ...(D.clients[n] || {}) }; s.clients[n] = { ...c, on, since: on ? (c.on && c.since) || now : c.since, at: now }; } });
    if (on) for (const n of names) if (!(D.clients[n] || {}).on) await addCheck({ client: n, by: (await getName()) || 'Someone', kind: 'start' });
    await render(true);
    toast(on ? (names.length === 1 ? 'Keep in touch is on for ' + names[0] + '.' : 'Keep in touch is on for ' + plural(names.length, 'client') + '.') : 'Keep in touch is off for ' + (names.length === 1 ? names[0] : plural(names.length, 'client')) + '.',
      async () => { await save(s => { for (const [n, c] of before) { if (c) s.clients[n] = { ...c, at: new Date().toISOString() }; else s.clients[n] = { on: false, at: new Date().toISOString() }; } }); render(true); });
  }

  // ---------------------------------------------------------------- client page
  async function forClient(name) {
    const D = await load(), c = D.clients[name] || {};
    if (!c.on) return { on: false, c };
    const A = await all(), r = A.rows.find(x => x.name === name);
    return { on: true, c, r, D };
  }
  async function clientBits(name) {
    const K = await forClient(name);
    const sw = `<span class="kt-sw" id="ktSw"><label class="switch"><input type="checkbox" data-act="ktwatch" data-v="${esc(name)}" aria-label="Keep in touch with ${esc(name)}" ${K.on ? 'checked' : ''}><span></span></label><span class="wswl">Keep in touch</span>${K.on ? `<select data-act="ktdays" data-v="${esc(name)}" aria-label="Quiet after" id="ktDays">${[['', 'after ' + ((K.D && K.D.set.days) || 31) + ' days (usual)'], ...[14, 21, 31, 45, 60, 90].map(n => [n, 'after ' + n + ' days'])].map(([v, l]) => `<option value="${v}" ${String(K.c.days || '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}</span>`;
    if (!K.on || !K.r) return { sw, top: '', side: '' };
    const r = K.r;
    let bar = '';
    if (r.quiet && !r.hold) bar = `<div class="kt-bar" id="ktBar">${r.st.photo ? `<img src="${oursImg(r.st.photo)}" alt="">` : ''}<div><b>${r.nodate && !r.st.newest ? 'No dated work yet.' : 'Quiet for ' + plural(r.days, 'day') + '.'}</b> ${r.st.newest ? 'Newest work is ' + esc(r.st.photo.name) + (r.st.from === 'first seen' ? ', first seen ' : ', published ') + short(r.st.newest) + '.' : ''} <span class="m">${whoDid(r.last)}</span></div><span class="sp"></span><button class="btn primary" data-act="ktreach" data-v="${esc(name)}">Reached out</button><button class="btn" data-act="ktsnooze" data-v="${esc(name)}" aria-haspopup="menu">Snooze ▾</button></div>`;
    else if (r.due && !r.hold) bar = `<div class="kt-bar due" id="ktBar"><div><b>Time for a check-in.</b> Still sending work, but ${r.reached ? 'nobody has spoken with them since ' + md(r.spokeAt) : 'nobody has reached out since watching began (' + md(r.spokeAt) + ')'}.</div><span class="sp"></span><button class="btn primary" data-act="ktreach" data-v="${esc(name)}">Reached out</button><button class="btn" data-act="ktsnooze" data-v="${esc(name)}" aria-haspopup="menu">Snooze ▾</button></div>`;
    else if (r.hold) bar = `<div class="kt-bar calm" id="ktBar"><div><b>${r.hold.kind === 'reached' ? 'Reached out' : r.hold.kind === 'away' ? 'Away' : 'Snoozed'}.</b> ${whoDid(r.hold)}. Back on the list ${md(r.hold.until)} if nothing new arrives.</div><span class="sp"></span><button class="btn ghost" data-act="ktwake" data-v="${esc(name)}">Put back on the list</button></div>`;
    const S = r.st.strip, mx = Math.max(1, ...S.map(s => s.photos)), lastAt = r.st.newest && r.st.from !== 'first seen' ? md(r.st.newest) : '';
    const strip = `<section class="card kt-cal" id="ktCal"><div class="kt-calh"><b>Photos published, last 12 months</b><span class="kfaint">${r.st.usual ? 'Usually new work every ' + plural(r.st.usual, 'day') + ' · ' : ''}${r.st.shoots ? plural(r.st.shoots, 'shoot day') + ' in 12 months' : 'No dates read yet'} · read from file names</span></div>
      <div class="kt-months">${S.map(s => `<div title="${s.photos.toLocaleString()} photos on ${plural(s.days, 'day')}"><span class="b"><i style="height:${s.photos ? Math.max(4, Math.round(s.photos / mx * 44)) : 3}px" class="${s.photos ? '' : 'z'}"></i></span>${esc(s.label)}<b>${s.photos ? s.photos.toLocaleString() : '–'}</b><small>${s.days ? plural(s.days, 'day') : ''}</small></div>`).join('')}</div>
      <div class="kt-calnote">${lastAt ? 'Newest published work: <b>' + lastAt + '</b>.' : ''}${r.st.usual ? ' It’s been ' + plural(r.days, 'day') + '.' : ''}${r.st.noDate >= 5 ? ' ' + r.st.noDate + ' of the 20 newest files have no date in the name.' : ''}</div></section>`;
    const list = [...r.checks].filter(x => x.kind !== 'start').reverse();
    const ev = ((await api.storage.local.get('ppTouchEv')).ppTouchEv || []).filter(e => e.client === name && e.kind === 'back').reverse();
    const k = r.c.contact || {};
    const side = `<section class="card kt-hist" id="ktHist"><h3><span class="kt-sq">${ICON}</span>Keep in touch</h3>
      <div class="kt-ct">${k.who || k.email || k.phone ? `${k.who ? `<b>${esc(k.who)}</b>` : ''}${k.email ? `<span>${esc(k.email)} <button class="lk" data-act="ktcopy" data-v="${esc(k.email)}" title="Copy">${COPY}</button></span>` : ''}${k.phone ? `<span>${esc(k.phone)} <button class="lk" data-act="ktcopy" data-v="${esc(k.phone)}" title="Copy">${COPY}</button></span>` : ''}` : '<span class="kfaint">No contact details yet</span>'}<button class="lk" data-act="ktcontact" data-v="${esc(name)}">${k.who || k.email || k.phone ? 'Edit' : 'Add contact'}</button></div>
      <div class="e"><b>${r.quiet ? 'Quiet since ' + (r.st.newest ? md(r.st.newest) : 'watching began') : 'Doing fine'}</b> · watched since ${md(Date.parse(r.c.since || '') || Date.now())}</div>
      ${list.slice(0, 4).map(x => { const back = ev.find(e => e.at > Date.parse(x.at)); return `<div class="e">${whoDid(x)}${back && x.kind === 'reached' ? ' · new work came ' + md(back.at) + ' (' + plural(Math.max(0, Math.round((back.at - Date.parse(x.at)) / DAY)), 'day') + ' later)' : ''}</div>`; }).join('')}
      ${list.length > 4 ? `<div class="e"><button class="lk" data-act="ktopen" data-v="hist">All ${list.length} check-ins ›</button></div>` : ''}</section>`;
    return { sw, top: bar + strip, side };
  }

  // ---------------------------------------------------------------- Clients list
  const NOT_WATCHED = '<span class="ktnw kfaint">Not watched</span>';
  const listUse = L => ({ w: L.w, on: n => n in L.rows, quiet: n => !!(L.rows[n] && L.rows[n].q), cell: n => (L.rows[n] || { cell: NOT_WATCHED }).cell, bell: n => n in L.rows ? `<span class="kt-bell" title="Keep in touch is on">${ICON}</span>` : '' });
  async function listInfo() {
    const A = await all();
    const by = new Map(A.rows.map(r => [r.name, r]));
    const cell = name => { const r = by.get(name); if (!r) return NOT_WATCHED; return `<span class="ktnw">${r.st.newest && r.st.from !== 'first seen' ? `<span class="d">${esc(md(r.st.newest))}</span>` : ''}${r.quiet && r.hold ? `<span class="kt-pill g" title="${r.hold.kind === 'reached' ? 'Reached out' : 'Snoozed'} until ${md(r.hold.until)}">Snoozed</span>` : pill(r)}</span>`; };
    // Plain data, so Clients and photos can keep it and draw at once the next time (listUse gives it its functions).
    return { w: A.rows.length, rows: Object.fromEntries(A.rows.map(r => [r.name, { q: !!(r.quiet && !r.hold), cell: cell(r.name) }])) };
  }

  // ---------------------------------------------------------------- Settings › General
  async function settingsGroup() {
    const { row, fold, group, sw } = SX;
    const D = await load(), w = Object.values(D.clients).filter(c => c && c.on).length;
    const sel = (id, act, opts, cur, label) => `<select id="${id}" class="sx-in kt-sel" data-act="${act}" aria-label="${label}">${opts.map(([v, l]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const ord = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
    return group('Keep in touch',
      row('clock', 'Quiet after', 'A watched client with no new published work for this long goes on Home’s list', sel('sKtDays', 'ktsetdays', [14, 21, 31, 45, 60, 90].map(n => [n, n + ' days']), D.set.days, 'Quiet after'), { id: 'sxKtDays' }) +
      row('star', 'Monthly reminder', 'Home shows a check-in line on this day each month, for a week', sel('sKtDay', 'ktsetday', Array.from({ length: 28 }, (_, i) => [i + 1, ord(i + 1) + ' of the month']), D.set.day, 'Monthly reminder day'), { id: 'sxKtDay' }) +
      row('file', 'Files with no date in the name', 'Count them by the day PageProof first saw them (only files added after watching began)', sw('id="sKtNoDate" data-act="ktsetnodate"', D.set.nodate, 'Files with no date in the name'), { id: 'sxKtNoDate' }) +
      row('team', 'Check in even when they send work', 'The monthly check-in also lists clients nobody has spoken with for this long', sel('sKtTalk', 'ktsettalk', [[0, 'Off'], ...[30, 45, 60, 90].map(n => [n, n + ' days'])], D.set.talk, 'Check in even when they send work'), { id: 'sxKtTalk' }) +
      row('repeat', 'Quiet after twice their usual gap', 'For clients who send work often: a weekly shooter shows up after 2 weeks, not a month', sw('id="sKtRhythm" data-act="ktsetrhythm"', D.set.rhythm, 'Quiet after twice their usual gap'), { id: 'sxKtRhythm' }) +
      fold('sxKtMsg', 'text', 'Check-in message', 'The ready message in Reached out. {name} and {date} are filled in',
        `<textarea id="sKtMsg" class="kt-msgin" rows="4" aria-label="Check-in message">${esc(D.set.msg || MSG)}</textarea><div class="kt-msgb"><button class="btn primary" data-act="ktsetmsg">Save</button><button class="btn ghost" data-act="ktsetmsg" data-v="reset">Back to the usual wording</button></div>`, false) +
      row('person', 'Clients watched', w ? plural(w, 'client') + '. Switch it on or off on each client’s page' : 'None yet. Switch it on on a client’s page', '<a class="btn kbtn" href="#clients">Open Clients</a>', { id: 'sxKtWatched' }), 'sxKt');
  }

  // ---------------------------------------------------------------- wiring
  Object.assign(ACTS, {
    ktopen: v => { state.ktOpen = ['quiet', 'held', 'all', 'hist'].includes(v) ? v : 'quiet'; if (route() !== 'home') location.hash = '#home'; else render(true); },
    ktclose: () => { state.ktOpen = ''; if (routeArg('touch')) history.replaceState(null, '', '#home'); render(true); },
    ktreach: v => reach(v),
    ktsnooze: (v, el) => snooze(v, el),
    ktwake: async v => { await addCheck({ client: v, by: (await getName()) || 'Someone', kind: 'wake' }); render(true); },
    ktcontact: v => editContact(v),
    ktcopy: v => ntCopy(v, 'Copied'),
    ktwatch: (v, el) => watch([v], !!(el && el.checked)),
    ktdays: async (v, el) => { await setClient(v, { days: +el.value || 0 }); render(true); toast(el.value ? v + ' goes quiet after ' + el.value + ' days.' : v + ' uses the usual ' + 'number of days.'); },
    ktbulk: async () => { const ns = [...state.cPicked]; if (!ns.length) return; state.cPicked = []; await watch(ns, true); },
    ktsetdays: async (v, el) => { await setting('days', +el.value || 31); toast('Watched clients go quiet after ' + el.value + ' days.'); },
    ktsettalk: async (v, el) => { await setting('talk', +el.value || 0); toast(+el.value ? 'The monthly check-in also lists clients nobody has spoken with for ' + el.value + ' days.' : 'The monthly check-in lists only quiet clients.'); },
    ktsetday: async (v, el) => { await setting('day', +el.value || 1); toast('Saved. The check-in comes on day ' + el.value + ' of each month.'); },
    ktsetnodate: async (v, el) => { await setting('nodate', !!el.checked); render(true); },
    ktsetrhythm: async (v, el) => { await setting('rhythm', !!el.checked); render(true); },
    ktsetmsg: async v => { const t = document.getElementById('sKtMsg'); await setting('msg', v === 'reset' || !t ? MSG : t.value.trim() || MSG); render(true); toast(v === 'reset' ? 'Back to the usual wording.' : 'Message saved.'); },
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.ktOpen && !document.querySelector('dialog[open]')) ACTS.ktclose(); });

  // Home: the line in What to do now, after strong claims and captures; the side panel.
  const beforeFinds = homeFinds;
  // eslint-disable-next-line no-global-assign
  homeFinds = async function () {
    const r = await beforeFinds.apply(this, arguments);
    try {
      const j = await homeJob();
      if (j) {
        let at = -1;
        r.jobs.forEach((x, i) => { if (['jobSince', 'jobStrong', 'jobLimit', 'jobCapture'].includes(x.id)) at = i; });
        r.jobs.splice(at + 1, 0, j);
      }
    } catch (e) { console.warn('PageProof keep in touch (Home):', e); }
    return r;
  };
  const home = V.home, homeAfter = V.home.after;
  V.home = async function () {
    if (routeArg('touch') && !state.ktArgDone) { state.ktOpen = 'quiet'; state.ktArgDone = true; }
    const h = await home.apply(this, arguments);
    let p = '';
    try { p = await panel(); } catch (e) { console.warn('PageProof keep in touch (panel):', e); }
    document.body.classList.toggle('ktopen', !!p);
    return h + p;
  };
  V.home.after = homeAfter;
  if (home.guard) V.home.guard = home.guard;

  // Client page: the switch beside ★, the quiet bar and the monthly strip above the folders,
  // and the check-in history and contact under Registrations.
  const photos = V.photos, photosAfter = V.photos.after, photosGuard = V.photos.guard;
  V.photos = async function () {
    let h = await photos.apply(this, arguments);
    try {
      const name = state.phClient;
      if (!name) return h;
      const b = await clientBits(name);
      const at = h.indexOf('id="photoCtl"'), sp = at < 0 ? -1 : h.indexOf('<span class="sp"></span>', at);
      if (sp > 0) h = h.slice(0, sp) + b.sw + h.slice(sp);
      if (b.top) { const i = h.indexOf('<div class="clsplit">'); if (i > 0) h = h.slice(0, i) + b.top + h.slice(i); }
      if (b.side) { const i = h.indexOf('</div><div class="clmain">'); if (i > 0) h = h.slice(0, i) + b.side + h.slice(i); }
    } catch (e) { console.warn('PageProof keep in touch (client page):', e); }
    return h;
  };
  V.photos.after = photosAfter;
  if (photosGuard) V.photos.guard = photosGuard;

  if (typeof SX !== 'undefined') SX.INDEX.push(['Keep in touch: quiet after', 'clients quiet reach out check in month', 'settings', 'sxKtDays'], ['Keep in touch: monthly reminder', 'check-in day month clients', 'settings', 'sxKtDay'],
    ['Keep in touch: files with no date', 'no date first seen', 'settings', 'sxKtNoDate'], ['Keep in touch: check in even when they send work', 'talk spoken monthly reminder', 'settings', 'sxKtTalk'], ['Keep in touch: twice their usual gap', 'rhythm often', 'settings', 'sxKtRhythm'], ['Keep in touch: check-in message', 'email text wording', 'settings', 'sxKtMsg']);

  return { forget: () => { MEMO.clear(); KEEP = KEEP.then(() => FC.meta.set('ktStats', {})).catch(() => {}); }, load, all, stats, homeJob, sinceItems, listInfo, listUse, settingsGroup, watch, addCheck, nextCheckin, checkinNow, MSG, ICON };
})();
