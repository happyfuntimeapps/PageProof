// Keep searching in the calm look (batch 5, the chosen picks 1 to 17): four tabs instead of one long
// page. Now (what is being searched, what is next, the search sites, the last searches),
// Progress (every photo searched once, kept up to date, the last days), Clients (every client)
// and Settings (Windows-Settings style rows). The workings are the same as before: every switch
// and button uses the same ACTS as the old page (fc-photos.js).
const KI = (() => {
  const s = (p, z = 16) => `<svg viewBox="0 0 16 16" width="${z}" height="${z}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  return {
    pause: s('<path d="M5.5 3.5v9M10.5 3.5v9"/>'), play: s('<path d="M5 3.2v9.6L12.6 8z"/>'),
    win: s('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M1.5 5.5h13M4.5 11h3"/>'),
    search: s('<circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4 14 14"/>'),
    photo: s('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="5.5" cy="6.3" r="1.3"/><path d="m2 12 3.8-3.6 2.7 2.4 2.2-1.8L14 12"/>'),
    copies: s('<rect x="2" y="4.5" width="8" height="9" rx="1"/><path d="M5 4.5V3a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-3"/>'),
    gauge: s('<path d="M2.5 11.5a5.5 5.5 0 1 1 11 0"/><path d="M8 11.5 10.8 7"/>'),
    ring: s('<circle cx="8" cy="8" r="5.8"/><path d="M8 2.2a5.8 5.8 0 0 1 5.8 5.8"/>'),
    clock: s('<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.4 1.6"/>'),
    credit: s('<path d="M3 3.5h10M3 6.5h10M3 9.5h6"/><circle cx="12" cy="11.5" r="2"/><path d="m13.4 12.9 1.1 1.1"/>'),
    eye: s('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>'),
    chev: s('<path d="m6 3.5 4.5 4.5L6 12.5"/>', 14),
    next: s('<path d="M3.5 3.5 9 8l-5.5 4.5z"/><path d="M12 3.5v9"/>'),   // Skip for now
    cal: s('<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5 1.8v2.4M11 1.8v2.4"/>'),
    flag: s('<path d="M3.5 14V2.5M3.5 3h8l-1.8 3 1.8 3h-8"/>'),
    star: s('<path d="m8 2 1.8 3.8 4.1.5-3 2.8.8 4.1L8 11.2 4.3 13.2l.8-4.1-3-2.8 4.1-.5z"/>'),
    step: s('<path d="M2 13.5h3v-3h3v-3h3v-3h3"/>'),
    goal: s('<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="3"/><circle cx="8" cy="8" r=".6" fill="currentColor"/>'),
    sun: s('<circle cx="8" cy="8" r="2.8"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"/>'),
    week: s('<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M4.5 9h1M7.5 9h1M10.5 9h1M4.5 11.5h1M7.5 11.5h1"/>'),
    acct: s('<circle cx="8" cy="5.5" r="2.7"/><path d="M2.8 14c.6-2.8 2.7-4.3 5.2-4.3s4.6 1.5 5.2 4.3"/>'),
    share: s('<circle cx="8" cy="8" r="6"/><path d="M8 2v6l4.2 4.2"/>'),
    num: s('<path d="M3 5.5h10M3 10.5h10M6.3 2.5 5 13.5M11 2.5 9.7 13.5"/>'),
    list: s('<path d="M5.5 4h8M5.5 8h8M5.5 12h8"/><circle cx="2.6" cy="4" r=".6" fill="currentColor"/><circle cx="2.6" cy="8" r=".6" fill="currentColor"/><circle cx="2.6" cy="12" r=".6" fill="currentColor"/>'),
    info: s('<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4M8 4.9v.2"/>'),
    warn: s('<path d="M8 1.8 1.5 13.5h13z"/><path d="M8 6.3v3.4M8 11.6v.2"/>'),
    tune: s('<path d="M2.5 4.5h6M11.5 4.5h2M2.5 11.5h2M7.5 11.5h6"/><circle cx="10" cy="4.5" r="1.5"/><circle cx="6" cy="11.5" r="1.5"/>'),
  };
})();
const KC = { blue: '#0067C0', green: '#0F7B0F', amber: '#C27C00', purple: '#8250DF', teal: '#00818A', red: '#C42B1C', grey: '#6E6E6E', pink: '#BF0077' };
// One design for a page with nothing on it yet (2026-12-21): an icon, a title, one line, one button.
const ppEmpty = (icon, title, line = '', act = '', o = {}) => `<section class="card ppempty${o.cls ? ' ' + o.cls : ''}"${o.id ? ` id="${o.id}"` : ''}>${kSq(o.color || KC.blue, icon, 64)}<h2>${title}</h2>${line ? `<p>${line}</p>` : ''}${act}</section>`;
const kSq = (c, i, z = 36) => `<span class="ksq" style="--c:${c};width:${z}px;height:${z}px">${i}</span>`;
const kRing2 = (f, z, w = 8, txt = '', label = '') => {
  f = Math.max(0, Math.min(1, f || 0));
  const r = z / 2 - w / 2 - 1, c = 2 * Math.PI * r;
  return `<span class="kring2" style="width:${z}px;height:${z}px;--hole:${((z - 2 * w - 2) / z).toFixed(3)}" role="img" aria-label="${esc(label || Math.round(f * 100) + '%')}"><svg width="${z}" height="${z}" viewBox="0 0 ${z} ${z}" aria-hidden="true"><circle cx="${z / 2}" cy="${z / 2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${w}"/><circle cx="${z / 2}" cy="${z / 2}" r="${r}" fill="none" stroke="var(--accent)" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${z / 2} ${z / 2})"/></svg>${txt ? `<b>${txt}</b>` : ''}</span>`;
};
const kAv = name => {
  const s = String(name || '?'), ini = s.replace(/ -.*$/, '').split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || '?';
  let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `<span class="kav" style="--h:${h}" aria-hidden="true">${esc(ini)}</span>`;
};
const kSeg = (label, act, opts, cur, v = x => x) => `<div class="wseg kseg" role="radiogroup" aria-label="${esc(label)}">${opts.map(([val, l, title]) => `<button role="radio" aria-checked="${val === cur}" class="${val === cur ? 'on' : ''}" data-act="${act}" data-v="${esc(v(val))}"${title ? ` title="${esc(title)}"` : ''}>${l}</button>`).join('')}</div>`;
const kSwitch = (attrs, on, label) => `<label class="switch"><input type="checkbox" ${attrs} aria-label="${esc(label)}" ${on ? 'checked' : ''}><span></span></label><span class="wswl">${on ? 'On' : 'Off'}</span>`;
// 2026-12-02 (Ben): no Clients tab here; Clients › Clients and photos has the same list and columns.
const KEEP_TABS = ['now', 'progress', 'settings'];
const KENG = { google: ['g', 'G'], yandex: ['y', 'Y'], bing: ['b', 'B'] };
const KSOC = { 'instagram.com': ['ig', 'IG'], 'facebook.com': ['fb', 'f'], 'x.com': ['x', 'X'], 'tiktok.com': ['tt', 'TT'], 'threads.net': ['x', '@'], 'linkedin.com': ['fb', 'in'], 'tumblr.com': ['x', 't'], 'youtube.com': ['y', '▶'] };
const kDay = iso => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

// Up next: a look at the line without taking anything from it. The line can take a moment to
// build on a big library, so the page never waits long for it: it shows when it is ready.
// 2026-12-10 (Ben's pick 5): each lane has its own Up next. g = Google's line (full searches),
// f = the Yandex + Bing quick-look line.
let KEEP_NEXT = null, KEEP_NEXT_P = null;
async function keepUpNext(skipIds) {
  if (KEEP_NEXT && Date.now() - KEEP_NEXT.at < 20000) return KEEP_NEXT.list;
  if (!KEEP_NEXT_P) {
    KEEP_NEXT_P = (async () => {
      try {
        const skip = new Set((skipIds || []).filter(Boolean));
        const clients = new Map((await FC.DB.all('clients')).map(c => [c.name, c]));
        const row = async (p, quick) => {
          const c = clients.get(p.client);
          const why = p.flag === 'hi' ? '⚑ High priority' : p.hot ? 'Copies just found' : c && c.priority ? '★ Priority client' : quick ? (p.quickAt ? 'Looking again' : 'First look') : !FC.searchedOnce(p) ? 'First search' : p.stolen ? 'Stolen before' : 'Keeping up to date';
          let thumb = ''; try { thumb = await FC.thumbOf(p) || ''; } catch (e) { /* no picture kept */ }
          return { id: p.id, name: p.name || '', client: p.client || '', why, thumb };
        };
        const gs = await FC.next(4, skip, { solo: false });
        const fs = await FC.next(4, new Set([...skip, ...gs.map(p => p.id)]), { solo: false, quick: true });
        const list = { g: [], f: [] };
        for (const p of gs) list.g.push(await row(p, false));
        for (const p of fs) list.f.push(await row(p, true));
        KEEP_NEXT = { at: Date.now(), list };
      } catch (e) { KEEP_NEXT = { at: Date.now(), list: { g: [], f: [] } }; }
      KEEP_NEXT_P = null;
      return KEEP_NEXT.list;
    })();
  }
  const late = Symbol('late');
  const got = await Promise.race([KEEP_NEXT_P, new Promise(r => setTimeout(() => r(late), state.draw && state.draw.auto ? 1500 : 250))]);
  if (got !== late) return got;
  // Not ready yet: draw without it, and once more when it is there.
  KEEP_NEXT_P && KEEP_NEXT_P.then(() => { if (state.shown === 'keep' && (state.keepTab || 'now') === 'now') renderAuto(); });
  return KEEP_NEXT ? KEEP_NEXT.list : null;
}
// The two lanes (Google | Yandex + Bing) from the search window's status. An older search window
// (before an update reloads it) has no lanes: its one photo goes in the lane its sites say.
function keepLanes(st) {
  if (st && st.lanes && st.lanes.g && st.lanes.f) return st.lanes;
  const c = st && st.current, sub = String((c && c.sub) || '');
  const g = !!c && /Google/.test(sub), f = !!c && (!g || /Yandex|Bing/.test(sub));
  return { g: { cur: g ? c : null, at: 0, gap: 0 }, f: { cur: f ? c : null, at: 0, gap: 0, withG: g && f }, old: true };
}
const kAbout = ms => ms < 50000 ? 'about ' + Math.max(5, Math.round(ms / 5000) * 5) + ' s' : ms < 90000 ? 'about 1 min' : 'about ' + Math.round(ms / 60000) + ' min';

// The account details reader: is it on, and what is it doing now.
async function keepAcctInfo() {
  const st = await api.storage.local.get(['ppAcctRead', 'fcAcctRead', 'fcAcctLimits']);
  const on = st.ppAcctRead !== false, a = st.fcAcctRead || {}, L = st.fcAcctLimits || {};
  const name = x => x === 'x' ? 'X' : x.replace(/\.com$/, '').replace(/^./, c => c.toUpperCase());
  const resting = Object.entries(L).filter(([, v]) => v.restUntil > Date.now()).map(([k, v]) => name(k) + ' until ' + kClock(v.restUntil));
  // Sites that said "too many requests" (429) and are left alone for a while.
  // 4.94: and websites that showed a robot check (to PageProof or in your own tab).
  if (globalThis.PP_PACE) for (const r of PP_PACE.rests()) if (!resting.some(x => x.startsWith(r.name + ' '))) resting.push(r.name + ' until ' + kClock(r.until) + (r.why === '429' ? ' (it said too many requests)' : ' (it showed a robot check, so PageProof leaves it alone)'));
  const fresh = a.beat && Date.now() - a.beat < 10 * 60000;
  const now = !on ? 'Off: account details are only read when you press "Read again now" on an account.'
    : fresh && (a.state === 'reading' || a.state === 'resting') && a.total ? 'Reading account details ' + Math.min(a.done + 1, a.total) + ' of ' + a.total + '.'
    : fresh && a.state === 'held' && a.why === 'paused' ? 'Paused with Keep searching.'
    : fresh && a.state === 'held' && a.why === 'hours' ? 'Waiting for your hours.'
    : fresh && a.state === 'held' && a.why === 'limit' ? 'Had enough for now: carries on at ' + kClock(a.until) + '.'
    : 'Followers, check mark, type and country of each social account, once a month.';
  return { on, now: now + (resting.length ? ' Resting now: ' + resting.join(', ') + '.' : '') };
}

// Whole library check (big batch #5): how many photos have a fingerprint so far.
function libText(m, k) {
  if (k.libCheck === false) return 'Off: each search only looks for the photo being searched.';
  const n = v => (v || 0).toLocaleString();
  const base = 'Every search also spots copies of your other photos. Fingerprints come from the small preview inside each photo, a few at a time while Keep searching runs.';
  if (!m.total) return base + ' Starting soon.';
  return base + ` ${n(m.have)} of ${n(m.total)} photos have one` + (m.left ? `, ${n(m.left)} to go.` : '.') + (m.none ? ` ${n(m.none)} have no preview inside and get one when searched.` : '');
}
// Photos with no small preview inside (improvement pick 10, 2026-12-22).
function libFullText(m, k, day) {
  const n = v => (v || 0).toLocaleString(), done = m.full || 0, left = m.none || 0;
  if (k.libFull === false) return `Off: ${left ? n(left) + ' photos have' : 'photos with'} no preview inside${left ? ' and' : ''} are left out until they are searched.`;
  const today = day && day.day === new Date().toDateString() ? day.n || 0 : 0;
  return `Reads those in full, newest first, only after 5 minutes without mouse or keys and at most ${FC.LIB_FULL_DAY} a day (Google Drive downloads each one). Only read, never changed.`
    + (done + left ? ` ${n(done)} of ${n(done + left)} done${today ? ', ' + n(today) + ' today' : ''}.` : '');
}
// The searching of the last 7 days: hours searched, hours paused by you, Google searches.
async function kWeekHours() {
  try {
    const D = await PP_STATS.all(), cut = PP_STATS.dayKey(new Date(Date.now() - 6 * 864e5));
    const by = {};
    for (const [d, v] of Object.entries(D.days || {})) if (d >= cut) for (const m of Object.values(v.k || {})) for (const [s, n] of Object.entries(m)) by[s] = (by[s] || 0) + n;
    const w = await FC.speed();
    return { work: ['running', 'waiting', 'fifty', 'idle'].reduce((a, s) => a + (by[s] || 0), 0) / 60, paused: (by.paused || 0) / 60, full: w.full * w.days, first: w.first * w.days };
  } catch (e) { return { work: 0, paused: 0, full: 0, first: 0 }; }
}
const kHrs = h => h >= 10 ? Math.round(h) + ' h' : Math.round(h * 10) / 10 + ' h';
// What pausing costs (improvement pick 2): one line under the week chart. Information only.
async function kPauseCost(store) {
  const w = await kWeekHours();
  if (w.paused < 0.5 || w.work < 0.5) return '';
  const held = Math.round(w.full / w.work * w.paused);
  return `<div class="kpcost" id="keepPauseCost"><b>Searched ${kHrs(w.work)} · Paused by you ${kHrs(w.paused)}</b><span class="kpbar" role="img" aria-label="Searched ${kHrs(w.work)}, paused by you ${kHrs(w.paused)}"><i style="width:${w.work / (w.work + w.paused) * 100}%"></i></span>
    <span>${held >= 5 ? `The pauses held back about ${(held >= 100 ? Math.round(held / 10) * 10 : held).toLocaleString()} Google searches this week.` : 'The pauses held back only a few searches this week.'}</span>${store.fcPauseAway || !FC.PAUSE_CHOICES.some(([v]) => v === 'away') ? '' : '<button class="btn" data-act="keeppausefor" data-v="away">Pause only while I work</button>'}</div>`;
}
// How long until every photo is searched once, for three sets of hours (improvement pick 3).
async function kHoursPick(k, F, rate, share) {
  if (!F.never || !k.on) return '';
  const w = await kWeekHours(), now = Math.max(1, k.hours === 'all' ? 24 : k.to - k.from);
  // First searches for each hour of searching: what this week really did, or the pace when there is too little of it.
  const real = w.work >= 3 && w.first >= 10, per = real ? w.first / w.work : rate.googlePerDay / now / share;
  if (!(per > 0)) return '';
  const from = k.hours === 'work' && k.from < 12 ? k.from : 8, eve = k.hours === 'work' && !k.weekdays && k.to >= 21;
  const work = k.hours === 'work' && !eve ? { from: k.from, to: k.to, weekdays: !!k.weekdays } : { from: 8, to: 18, weekdays: true };
  const hr = h => h === 0 || h === 24 ? 'midnight' : h === 12 ? 'noon' : (h % 12) + (h < 12 ? ' AM' : ' PM');
  const long = (h, wd) => {
    let days = F.never / (per * h); if (wd) days *= 7 / 5;
    return days < 1.5 ? 'About a day' : days < 21 ? 'About ' + Math.round(days) + ' days' : days < 70 ? 'About ' + Math.round(days / 7) + ' weeks' : days < 730 ? 'About ' + Math.round(days / 30.4) + ' months' : days < 3650 ? 'About ' + Math.round(days / 365) + ' years' : 'Over 10 years';
  };
  const O = [
    { on: k.hours === 'work' && !eve, b: 'Work hours', t: `${work.weekdays ? 'Weekdays' : 'Every day'}, ${hr(work.from)} to ${hr(work.to)}`, d: long(Math.max(1, work.to - work.from), work.weekdays), v: `work|${work.from}|${work.to}|${work.weekdays ? 1 : 0}` },
    { on: eve, b: 'Evenings and weekends too', t: `Every day, ${hr(eve ? k.from : from)} to ${hr(eve ? k.to : 23)}`, d: long(eve ? k.to - k.from : 23 - from, false), v: `work|${from}|23|0` },
    { on: k.hours === 'all', b: 'All day and night', t: 'Only while this computer is on and awake', d: long(24, false), v: 'all' },
  ];
  return `<div class="khpick" id="keepHours"><div class="khp-h"><b>How long until every photo is searched once</b><span class="kfaint">${real ? 'An estimate from your own speed this week, with no pauses' : 'An estimate from the pace you picked, with no pauses'}</span></div>
    <div class="khp-g">${O.map(o => `<div class="khp${o.on ? ' on' : ''}"><span>${o.b}${o.on ? ' (now)' : ''}</span><b class="num">${o.d}</b><span>${o.t}</span>${o.on ? '' : `<button class="btn" data-act="keephours" data-v="${o.v}" aria-label="Use these hours: ${o.b}">Use this</button>`}</div>`).join('')}</div></div>`;
}
// Which photo years find copies (improvement pick 9), and which years get most first searches.
// Search pick 1 (2026-12-23): what you asked for next to what Google really searched in the last 7
// days, so a setting that is not followed shows (FC.dayLog counts each first search by photo year).
const KYR_ENOUGH = 20;
// The four kinds of second try (FC.TRY_KINDS): name, and what it does.
const TRY_WORDS = {
  mid: ['The middle of the photo', 'Copies cropped tight often only match on the middle'],
  name: ['The photo with its name', 'The whole photo, with the name from its file name (like Jane Doe) added to the search'],
  mirror: ['Left and right swapped', 'Some copies are mirrored to hide them'],
  busy: ['The busiest part', 'The part with the most detail, away from the middle'],
};
function kYearTruth(k, YR, days) {
  const good = new Set(YR.rows.filter(r => r.good).map(r => r.y)), now = new Date().getFullYear();
  const week = new Date(); week.setDate(week.getDate() - 6); const from = week.getFullYear() + '-' + String(week.getMonth() + 1).padStart(2, '0') + '-' + String(week.getDate()).padStart(2, '0');
  let g = 0, nw = 0, other = 0, re = 0;
  for (const [d, v] of Object.entries(days || {})) if (d >= from && v) { re += v.re || 0; for (const [y, n] of Object.entries(v.yr || {})) if (good.has(+y)) g += n; else if (+y >= now) nw += n; else other += n; }
  const n = g + nw + other, pc = x => Math.round(x / n * 100), ok = n && g / n >= 0.55;
  const bar = parts => `<span class="ksb">${parts.filter(p => p[1] > 0).map(([c, w, t]) => `<span class="${c}" style="flex:${w}" title="${t}">${w >= 14 ? t : ''}</span>`).join('')}</span>`;
  return `<div class="kyt" id="keepTruth"><span>You asked for</span>${bar([['s2', 67, '2 in 3: years that find copies'], ['s3', 33, '1 in 3: newest']])}<span></span>
    <span>Searched</span>${n ? bar([['s2', pc(g), pc(g) + '% years that find copies'], ['s3', pc(nw), pc(nw) + '% newest'], ['s4', pc(other), pc(other) + '% other years']]) : '<span class="kfaint">Counting starts with the next search</span>'}${n < KYR_ENOUGH ? (n ? '<span class="ktag">Too few yet</span>' : '<span></span>') : ok ? '<span class="ktag ok">On target</span>' : '<span class="ktag warn">Off target</span>'}
    <span class="kfaint kytx">First searches on Google in the last 7 days (${n.toLocaleString()}). Photos that jump the line (High priority, new in Drive, in the paper) are not counted.${re ? ' ' + plural(re, 'search', 'searches') + ' looked at a photo again.' : ''}</span></div>`;
}
function kYears(k, YR, days) {
  if (!YR.rows.some(r => r.rate != null && r.y)) return '';
  // The newest 5 years one by one, everything before them together.
  const known = YR.rows.filter(r => r.y && r.n), top = known.slice(0, 5), rest = known.slice(5);
  const rows = top.map(r => ({ l: String(r.y), n: r.n, hit: r.hit }));
  if (rest.length) rows.push({ l: rest.length > 1 ? 'Before ' + top[top.length - 1].y : String(rest[0].y), n: rest.reduce((a, r) => a + r.n, 0), hit: rest.reduce((a, r) => a + r.hit, 0) });
  for (const r of rows) r.v = r.n >= 50 ? r.hit / r.n * 100 : null;
  const mx = Math.max(1, ...rows.map(r => r.v || 0)), on = k.yearMix !== 'newest';
  const num = v => v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
  return `<div class="kyears" id="keepYears"><b>Which photo years find copies</b><span class="kfaint">Out of 100 photos looked at, how many had a copy (Stolen, Licensed or Same photo)</span>
    <div class="kyr-g">${rows.map(r => `<span>${r.l}</span><i title="${r.hit.toLocaleString()} of ${r.n.toLocaleString()} photos"><u class="${r.v != null && r.v >= mx * 0.75 ? 'hi' : ''}" style="width:${r.v == null ? 0 : r.v / mx * 100}%"></u></i>${r.v == null ? '<em>Too few yet</em>' : `<b class="num">${num(r.v)}</b>`}`).join('')}</div>
    <div class="kyr-s"><span>First searches go to</span>${kSeg('First searches go to', 'keepyears', [['newest', 'Mostly newest'], ['copies', 'Years that find copies']], on ? 'copies' : 'newest')}</div>
    <span class="kfaint">${!on ? '2 in 3 to the newest photos, 1 in 3 to a random older year.' : YR.enough ? '1 in 3 to the newest photos, 2 in 3 to the years with the longest bars. Years with few searches so far get a turn too. High priority photos still go first.' : 'Starts by itself once enough photos of two or more years were looked at. Until then: mostly newest.'}</span>${on && YR.enough ? kYearTruth(k, YR, days) : ''}</div>`;
}
// 2026-11-30: Keep searching opens with the last numbers at once; fresh ones are drawn when they are in.
const keepFresh = () => { if (state.shown === 'keep') renderAuto(); };
V.keep = async () => {
  if (routeArg('start50')) { history.replaceState(null, '', '#keep'); setTimeout(() => ACTS.fifty(), 300); }
  if (routeArg('clients') || routeArg('tab') === 'clients') { location.hash = 'clients'; return ''; }
  // The address says which tab is open, so a reload (or an update) opens the same one.
  const TAB = state.keepTab = KEEP_TABS.includes(routeArg('tab')) ? routeArg('tab') : 'now';
  // Asked side by side, and opening the page shows the last progress numbers while new ones are counted (2026-12-24).
  const [k, cov, hw, store] = await Promise.all([FC.keep(), FC.coverageSoft(keepFresh, !(state.draw || {}).keep).then(v => v || FC.coverage()), ppHardware(), api.storage.local.get(['fcStatus', 'fcToday', 'fcRest', 'fcPause', 'fcPauseUntil', 'fcPauseAway', 'fcYears', 'fcLibFull', 'fcShoots', 'fcFifty', 'fcLadder', 'fcRecent', 'fcDays', 'rsSettings', 'fcReopened', 'fcRestWhy', 'fcRestAt', 'fcCrop', 'fcTheir'])]);
  PP_LAPS.lap('the settings and progress numbers');
  const st = store.fcStatus, lad = store.fcLadder || null;
  const lib = TAB === 'settings' ? (await FC.meta.get('libLooks').catch(() => null)) || {} : {};
  const alive = !!(st && Date.now() - st.beat < 90000);
  const s = !k.on ? 'off' : store.fcPause ? 'paused' : alive ? st.state : st && st.state === 'closed' ? 'closed' : 'waiting';
  const [tl] = STATE_TAG[s] || ['Starting', 'grey'];
  const today = store.fcToday && store.fcToday.day === new Date().toDateString() ? store.fcToday : { searched: 0, found: 0 };
  const F = cov.first, G = cov.groups;
  const rate = firstPerDay(k, hw, F.week, await FC.speed(), lad);
  const sp = rate.sp || {};
  const ORDER = ['Gentle', 'Steady', 'Faster'];
  const pace = ORDER[Math.min(ORDER.indexOf(k.pace), ORDER.indexOf(hw.limits.pace))] || 'Steady';
  const hrs = k.hours === 'all' ? 24 : Math.max(1, k.to - k.from);
  const perDay = Math.round(rate.ladOn ? rate.googlePerDay : 60 / FC.PACE[pace] * hrs);
  const share = [2, 3, 4].includes(k.firstShare) ? k.firstShare : 3;
  const rows = firstClientRows(F);
  const pct = F.total ? Math.floor(F.done / F.total * 100) : 100;
  const q = Math.max(F.quick || 0, F.done), qpct = F.total ? Math.floor(q / F.total * 100) : 100;
  const by = firstDoneBy(F.never, rate), qby = firstDoneBy(F.total - q, { perDay: rate.quickPerDay, weekdays: rate.weekdays });
  const bare = t => String(t || '').replace('~ ', '');
  const goal = FC.goalPlan(k, F.never, hw.limits.pace);
  const fifty = !!(store.fcFifty && store.fcFifty.beat && store.fcFifty.running !== false && Date.now() - store.fcFifty.beat < 5 * 60000);

  // ---- control line: the tabs, then on/off, Pause and Show search window
  const tabs = [['now', 'Now'], ['progress', 'Progress'], ['settings', 'Settings']];
  const ctl = `<div class="rvn-ctl kctl"><div class="utabs" role="tablist" aria-label="Keep searching">${tabs.map(([v, l, c]) => `<button role="tab" aria-selected="${v === TAB}" class="${v === TAB ? 'on' : ''}" data-act="keeptab" data-v="${v}">${l}${c ? ` <span>${c}</span>` : ''}</button>`).join('')}</div><span class="sp"></span>
    ${k.on ? `<div class="konoff"><label class="switch"><input type="checkbox" data-act="keepon" aria-label="Keep searching" checked><span></span></label><span class="wswl" id="keepState">On</span></div>` : ''}
    ${k.on ? `${store.fcPause ? `<button class="btn kbtn" data-act="keeppause">${KI.play}Resume</button>` : kPauseMenu()}<button class="btn kbtn" data-act="keepshow">${KI.win}Show search window</button>` : ''}</div>`;

  // ---- info bars (the old banners)
  let bars = await driveBanner();
  // Pause for a while (big batch #3): a timed pause says when it starts again by itself.
  if (k.on && store.fcPause) bars += `<div class="kbar warn" role="status" id="keepPausedBar">${kSq(KC.amber, KI.pause, 28)}<div><b>${store.fcPauseAway ? 'Paused while you work' : 'Paused ' + esc(FC.pauseWords(store.fcPauseUntil))}</b><span>${store.fcPauseAway ? 'Searching starts again by itself 5 minutes after your last click or key, and stops again when you come back.' : store.fcPauseUntil ? 'Searching starts again by itself then. Nothing is lost while it waits.' : 'Nothing is searched until you press Resume. Next time, pick how long, and it starts again by itself.'}</span></div><span class="sp"></span>${store.fcPauseUntil ? '<button class="btn" data-act="keeppausemore" data-v="60">Add 1 hour</button>' : ''}<button class="btn primary" data-act="keeppause">${KI.play}Resume now</button></div>`;
  if (k.on && !store.fcPause && store.fcPauseAway) bars += `<div class="kbar info" role="status" id="keepAwayBar">${kSq(KC.blue, KI.pause, 28)}<div><b>Searching only while you are away</b><span>It pauses by itself as soon as you use the mouse or keys.</span></div><span class="sp"></span><button class="btn" data-act="keepon2">Search all the time</button></div>`;
  if (k.on && !store.fcPause && st && st.state === 'closed') bars += `<div class="kbar warn" role="alert">${kSq(KC.amber, KI.warn, 28)}<div><b>Keep searching is stopped</b><span>Its search window was closed, so no new photos are being searched.</span></div><span class="sp"></span><button class="btn primary" data-act="keepshow">${KI.play}Start it again</button></div>`;
  const ro = store.fcReopened;
  if (ro && ro.at && !ro.seen && Date.now() - ro.at <= 3 * 3600000) bars += `<div class="kbar info" role="status" id="keepReopened">${kSq(KC.blue, KI.info, 28)}<div><b>The search window was closed, so PageProof opened it again</b><span>It carried on where it was at ${kClock(ro.at)}. Nothing was lost.</span></div><span class="sp"></span><button class="btn" data-act="reopenpause">${KI.pause}Pause searching</button><button class="btn" data-act="reopenok">OK</button></div>`;

  let body = '';
  // ================================================================ NOW
  if (TAB === 'now') {
    const clients = new Map((await FC.DB.all('clients')).map(c => [c.name, c]));
    const top = [60, 40, 30].includes(+k.ladderTop) ? +k.ladderTop : 40, nSteps = FC.LADDER.indexOf(top) + 1, gStep = lad && lad.g ? lad.g.step + 1 : 1;
    const offText = { off: 'Turn it on and PageProof searches your clients\' photos in the background while you work. You can stop it any time.', paused: store.fcPauseAway ? 'Paused while you work. It carries on 5 minutes after your last click or key.' : 'Paused by you. Press Resume and it carries on where it was.', closed: 'Its search window was closed, so no new photos are being searched.' }[s];
    const brokenE = await FC.brokenEngines(), restE = Object.fromEntries(Object.entries(store.fcRest || {}).filter(([, t]) => t > Date.now()));
    const engOnE = ((store.rsSettings || {}).engines) || {};
    let hero;
    // Off, paused, closed or still starting: one calm card that says so (as before).
    if (offText || !alive) {
      hero = `<section class="card khero" id="keepNow">
      <span class="kbig none">${KI.photo}</span>
      <div class="khm">
        ${s === 'off' ? '' : `<span class="klive idle ${s}">${esc(tl)}</span>`}
        <h2>${s === 'off' ? 'Keep searching is off' : esc(offText ? tl : 'Starting the search window…')}</h2>
        ${offText ? `<p class="kmuted">${esc(offText)}</p>` : ''}
        ${s === 'off' ? `<div class="kgo" id="keepGo"><button class="btn primary kgobtn" data-act="keepturnon">${KI.play}Turn on Keep searching</button><span class="kfaint">About ${perDay.toLocaleString()} photos a day on this computer</span></div>` : ''}
      </div></section>`;
    } else {
      // 2026-12-10 (Ben's picks 1-6): Google Lens and Yandex + Bing each get their own box.
      const L = keepLanes(st), now = Date.now();
      const next = await keepUpNext([L.g.cur && L.g.cur.id, L.f.cur && L.f.cur.id]);
      const lastLane = (await api.storage.local.get('fcLastLane')).fcLastLane || {};
      const chip = name => name ? `<div class="kchips"><span class="kchip" title="${clients.get(name) && clients.get(name).priority ? 'Priority client' : ''}">${kAv(name)}${esc(name)}${clients.get(name) && clients.get(name).priority ? KI.star : ''}</span></div>` : '';
      const found = r => r.fresh > 0 ? plural(r.fresh, 'new copy', 'new copies') : r.links > 0 ? 'only copies seen before' : 'nothing found';
      const lane = (id, engs, title, kind, sec) => {
        const ln = L[id], c = ln.cur, list = next ? next[id] || [] : null;
        const es = engs.filter(e => engOnE[e] !== false);
        const restAt = es.length && es.every(e => restE[e] || brokenE[e]) ? Math.min(...es.map(e => restE[e] || brokenE[e])) : 0;
        const nextAt = ln.at && ln.at > now ? ln.at : 0;
        // What the lane is doing: searching a photo, waiting for its turn, resting or switched off.
        const tag = c ? `<span class="klive"><span class="kpulse2"></span>Searching now</span>`
          : !es.length ? `<span class="klive idle">Switched off</span>`
          : restAt ? `<span class="klive idle resting">Rests until ${esc(kClock(restAt))}</span>`
          : s === 'running' || s === 'waiting' ? `<span class="klive idle"><span class="kdot"></span>${nextAt ? 'Next search in ' + kAbout(nextAt - now) : 'Next search soon'}</span>`
          : `<span class="klive idle ${s}">${esc(tl)}</span>`;
        const nx = !c && list && list[0] ? list[0] : null;
        const shown = c ? { id: c.id, name: c.name, client: c.client != null ? c.client : String(c.sub || '').split(' · ')[0], thumb: c.thumb } : nx;
        const nowBox = shown ? `<div class="klnow${c ? '' : ' wait'}">${shown.thumb ? `<img class="kbig" src="${safeImg(shown.thumb)}" alt="">` : `<span class="kbig none">${KI.photo}</span>`}
          <div class="khm">${c ? '' : `<span class="kfaint">Next on ${esc(title)}</span>`}<h2 title="${esc(shown.name)}">${esc(shown.name)}</h2>${chip(shown.client)}
            ${c && id === 'f' && L.f.withG ? '<span class="kfaint">With Google: its first full search</span>' : c && c.owed ? '<span class="kfaint">Catching up after a rest</span>' : ''}
            ${shown.id && shown.id !== 'selftest' && (c ? s === 'running' : true) ? `<div class="kskip"><button class="btn kbtn" data-act="keepskip" data-v="${esc(shown.id)}" title="${c ? 'Stop this photo\'s search for now and go straight to the next one. It stays in the line and is searched again later.' : 'Leave this photo out for an hour. It stays in the line and is searched later.'}">${KI.next}Skip for now</button></div>` : ''}
          </div></div>`
          : `<div class="klnow none"><span class="kbig none">${KI.photo}</span><div class="khm"><span class="kfaint">${list == null ? 'Working out the line…' : 'Nothing is due right now.'}</span></div></div>`;
        // The countdown (pick 4): how often, when the next one starts, and a bar that fills up.
        // While Google waits, its last search's result shows instead (pick 3).
        const last = lastLane[id];
        let pace = `${KI.clock}<span>1 photo every ${secWords(Math.round(ln.gap ? ln.gap / 1000 : sec))}`;
        if (!c && id === 'g' && last && last.at) pace = `${KI.clock}<span>Last: ${esc(last.name)} at ${esc(kClock(last.at))} · <b>${esc(found(last))}</b>`;
        else if (nextAt && !restAt) pace += ` · next one in <b>${esc(kAbout(nextAt - now))}</b>`;
        pace += '</span>';
        const gap = ln.gap || sec * 1000, left = nextAt ? nextAt - now : 0;
        const bar = nextAt && !restAt && gap > 0 && !(!c && id === 'g' && last && last.at) ? `<span class="kwait" aria-hidden="true"><i style="--from:${Math.max(0, Math.min(100, (1 - left / gap) * 100)).toFixed(1)}%;animation-duration:${Math.max(1, Math.round(left / 1000))}s"></i></span>` : '';
        const rest = (list || []).filter(p => !shown || p.id !== shown.id).slice(0, 3);
        return `<div class="klane2" data-lane="${id}">
          <div class="klh">${engs.map(e => `<span class="keng ${KENG[e][0]}" aria-hidden="true">${KENG[e][1]}</span>`).join('')}<b>${esc(title)}</b><span class="kfaint">· ${kind}</span><span class="sp"></span>${tag}</div>
          ${nowBox}
          <div class="klpace">${pace}${bar}</div>
          <div class="knext"><div class="kh3">${c || !nx ? 'Up next' : 'Then'} on ${esc(title)} <span>in about this order</span></div>
            ${list == null ? '<p class="kfaint">Working out the line…</p>' : rest.length ? rest.map(p => `<div class="knr">${p.thumb ? `<img src="${safeImg(p.thumb)}" alt="">` : `<span class="knph">${KI.photo}</span>`}<span class="kn1"><b title="${esc(p.name)}">${esc(p.name)}</b><span>${esc(p.client)}</span></span><span class="kwhy">${esc(p.why)}</span></div>`).join('') : '<p class="kfaint">Nothing else is due right now.</p>'}
          </div></div>`;
      };
      const quiet = !['running', 'waiting', 'idle'].includes(s) && st.text ? `<span class="kfaint">${esc(st.text)}</span>` : '';
      hero = `<section class="card klanes" id="keepNow">
        <div class="klrow">${lane('g', ['google'], 'Google Lens', 'full search', rate.gSec)}<span class="kldiv"></span>${lane('f', ['yandex', 'bing'], 'Yandex + Bing', 'quick look', rate.fSec)}</div>
        <div class="klfoot"><span>${KI.step}${rate.ladOn ? `Speed step ${gStep} of ${nSteps}` : esc(pace) + ' pace'} · about ${perDay.toLocaleString()} photos a day on Google</span>${quiet || '<span class="kfaint">A copy found in a quick look sends that photo to Google next.</span>'}</div>
      </section>`;
    }
    // Search sites: a light, today's count and when a resting site comes back.
    const broken = await FC.brokenEngines(), rest = Object.fromEntries(Object.entries(store.fcRest || {}).filter(([, t]) => t > Date.now()));
    const engOn = ((store.rsSettings || {}).engines) || {}, engN = today.eng || {};
    const owedN = await FC.owedCounts().catch(() => ({}));   // 4.126 (pick 4): photos to catch up on each site
    const engRows = ['google', 'yandex', 'bing'].map(e => {
      const off = engOn[e] === false;
      const [c, t] = off ? ['off', 'Off'] : broken[e] ? ['bad', 'May have stopped'] : rest[e] ? ['warn', 'Rests until ' + kClock(rest[e])] : ['ok', 'Working'];
      const owe = !off && owedN[e] ? owedN[e].toLocaleString() + (owedN[e] === 1 ? ' photo' : ' photos') : '';
      const sub = off ? 'Switched off in Settings' : broken[e] ? 'Found nothing for a while. Tried again at ' + kClock(broken[e]) + (owe ? ' · ' + owe + ' to catch up' : '') : rest[e] ? FC.restWords(e, rest[e], store) + (owe ? ' · ' + owe + ' to catch up after' : '') : owe ? 'Catching up: ' + owe + ' missed while it rested' : e === 'google' ? 'Full search of every photo' : 'Quick look at every photo';
      return `<div class="ksr e" data-e="${e}"><span class="keng big ${KENG[e][0]}" aria-hidden="true">${KENG[e][1]}</span><span class="kn1"><b>${esc(FC.ENGINE_NAME[e])}</b><span>${esc(sub)}</span></span><span class="kst ${c}"><i></i>${esc(t)}</span><span class="kcnt num">${(engN[e] || 0).toLocaleString()} today</span></div>`;
    }).join('');
    let socRows = '', socMore = 0;
    if (globalThis.PP_PACE) {
      const all = await PP_PACE.load(), now = Date.now(), dayS = new Date().toDateString();
      const main = ['instagram.com', 'facebook.com', 'x.com', 'tiktok.com'];
      const sites = Object.keys(PP_PACE.GAP), shown = sites.filter(x => main.includes(x) || ((all[x] || {}).until > now));
      socMore = sites.length - shown.length;
      socRows = shown.map(site => {
        const v = all[site] || {}, n = v.day === dayS ? v.n || 0 : 0, cap = PP_PACE.DAY[site], cool = v.until > now, full = n >= cap;
        const sub = cool && v.why && v.why !== '429' ? `Showed a robot check at ${kClock(v.restAt || now)}` : cool ? `Said "too many requests" at ${kClock(v.restAt || now)}${v.strikes > 1 ? ', time ' + v.strikes + ' today' : ''}` : `1 page every ${PP_PACE.GAP[site] / 1000} s`;
        const [c, t] = cool ? ['warn', 'Cooling down until ' + kClock(v.until)] : full ? ['warn', 'Enough for today'] : ['ok', 'Working'];
        const [cls, l] = KSOC[site] || ['x', '?'];
        return `<div class="ksr s" data-s="${esc(site)}"><span class="keng big ${cls}" aria-hidden="true">${l}</span><span class="kn1"><b>${esc(PP_PACE.nameOf(site))}</b><span>${esc(sub)}</span></span><span class="kst ${c}"><i></i>${esc(t)}</span><span class="kcnt num">${n.toLocaleString()} of ${cap.toLocaleString()} today</span></div>`;
      }).join('');
    }
    const sites = `<section class="card ksites" id="keepSites"><div class="kscol"><div class="kh2">Search sites <span class="gl-i" tabindex="0" data-help="PageProof never tries to get past a robot check. That site rests (30 minutes the first time, longer if it asks again the same day) and the others carry on. A robot check in Breaking News or Credit search only rests those text searches, not Google Lens." aria-label="PageProof never tries to get past a robot check. That site rests (30 minutes the first time, longer if it asks again the same day) and the others carry on. A robot check in Breaking News or Credit search only rests those text searches, not Google Lens.">i</span><a href="#health">Why a site may stop</a></div>${engRows}
      <p class="kfoot gl-small">PageProof never tries to get past a robot check. That site rests (30 minutes the first time, longer if it asks again the same day) and the others carry on. A robot check in Breaking News or Credit search only rests those text searches, not Google Lens.</p></div>
      <div class="kscol"><div class="kh2">Social media <span class="gl-i" tabindex="0" data-help="After &quot;too many requests&quot; a site rests 1 hour, then 2, 4, 8, up to 12. It clears by itself." aria-label="After &quot;too many requests&quot; a site rests 1 hour, then 2, 4, 8, up to 12. It clears by itself.">i</span>${socMore > 0 ? ` <span class="kfaint">+ ${socMore} more working</span>` : ''}</div>${socRows}
      <p class="kfoot gl-small">After "too many requests" a site rests 1 hour, then 2, 4, 8, up to 12. It clears by itself.</p></div></section>`;
    const days = await glSearchDays();
    const tiles = `<div class="ktiles2" id="keepTiles">
      ${[[KC.blue, KI.search, today.searched.toLocaleString(), 'Photos searched today', today.quick ? `+${today.quick.toLocaleString()} quick looks on Yandex and Bing` : 'Full searches with Google'],
        [KC.green, KI.copies, today.found.toLocaleString(), 'New copies today', '<a href="#found">See them in All copies ›</a>'],
        [KC.purple, KI.gauge, '~' + perDay.toLocaleString(), 'Photos a day at this speed', sp.days ? `This week: ${Math.round(sp.full).toLocaleString()} a day` : 'Shown after the first day'],
        [KC.teal, KI.ring, pct + '%', 'Every photo searched once', `${F.done.toLocaleString()} of ${F.total.toLocaleString()} · <a data-act="keeptab" data-v="progress" href="#keep?tab=progress">Progress ›</a>`]]
        .map(([c, i, b, l, x], ti) => { const z = s === 'off' && /^(0|~0|0%)$/.test(String(b)); return `<div class="card kt2${z ? ' kzero' : ''}">${kSq(c, i, 40)}<span><b class="num">${b}</b><span class="l">${l}</span><span class="s">${z && !/<a /.test(x) ? 'Starts counting once Keep searching is on' : x}</span>${glLine([days.searched, days.found][ti], c, l)}</span></div>`; }).join('')}</div>`;
    const rec = (store.fcRecent || []).filter(r => r && r.at).slice(0, 8);
    const found = r => r.fresh > 0 ? ['acc', plural(r.fresh, 'new copy', 'new copies')] : r.links > 0 ? ['ok', 'Only copies seen before'] : ['', 'Nothing found'];
    const recent = `<section class="card krecent" id="keepRecent"><div class="kh2">Last searches <span class="kfaint">${plural(today.searched, 'photo')} today</span><a href="#searches">All searches ›</a></div>
      ${rec.length ? `<div class="krh"><span>Time</span><span>Photo</span><span>Client</span><span>Search site</span><span>What it found</span></div>
      ${rec.map(r => { const [c, w] = found(r); return `<div class="krr"><span class="kfaint num">${esc(new Date(r.at).toDateString() === new Date().toDateString() ? kClock(r.at) : shortDate(new Date(r.at).toISOString()))}</span><span class="kph">${r.thumb ? `<img src="${safeImg(r.thumb)}" alt="">` : `<span class="knph">${KI.photo}</span>`}<b title="${esc(r.name)}">${esc(r.name)}</b></span><span class="kcl">${esc(r.client || 'Client unknown')}</span><span class="kfaint">${esc((r.eng || []).map(e => FC.ENGINE_NAME[e] || e).join(', ') || r.by || '')}${r.quick ? ' · quick look' : ''}${r.crop != null ? ' · second try' : ''}${r.their ? ' · the version on ' + esc(r.their) : ''}</span><span><span class="ktag ${c}">${esc(w)}</span>${r.crop != null ? ` <span class="ktag${r.crop ? ' acc' : ''}" title="The whole photo found nothing, so Google Lens tried once more: ${esc(TRY_WORDS[r.kind || 'mid'][0].toLowerCase())}">${r.crop ? 'Second try found ' + r.crop : 'Second try: nothing either'}</span>` : ''}</span></div>`; }).join('')}`
      : s === 'off' ? `<div class="kempty"><span class="ksq" style="--c:${KC.blue};width:40px;height:40px">${KI.search}</span><div><b>No searches yet today</b><span>Each photo lands here the moment its search is done, with what it found.</span></div><button class="btn primary kbtn" data-act="keepturnon">${KI.play}Turn on Keep searching</button></div>`
      : '<p class="kmuted">No searches yet. Each photo shows up here as soon as its search is done, with what it found.</p>'}</section>`;
    let fiftyJob = null;
    if (fifty && store.fcFifty.id) try {
      const j = await RS_DB.get('jobs', store.fcFifty.id);
      if (j && j.pics) { const d = j.pics.filter(p => Object.values(p.runs).every(r => !['wait', 'go', 'captcha'].includes(r.state))).length; fiftyJob = { done: d, total: j.pics.length, left: j.pics.length - d > 0 ? Math.max(1, Math.round((j.pics.length - d) * 0.6)) + ' min' : '' }; }
    } catch (e) { /* no job yet */ }
    let nextStart = 'Starts when you press the button';
    if (k.fiftyAuto && /^\d\d:\d\d$/.test(k.fiftyTime || '')) {
      const d = new Date(), [h, m] = k.fiftyTime.split(':').map(Number);
      d.setHours(h, m, 0, 0);
      while (d.getTime() <= Date.now() || d.getDay() % 6 === 0) d.setDate(d.getDate() + 1);
      const t = new Date(); const tm = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).toDateString();
      nextStart = 'Next start: ' + (d.toDateString() === t.toDateString() ? 'today' : d.toDateString() === tm ? 'tomorrow' : d.toLocaleDateString(undefined, { weekday: 'long' })) + ' ' + kClock(d.getTime());
    }
    const fiftyCard = `<section class="card kfifty" id="keepFifty"><div class="kh2">Daily batch <span class="gl-i" tabindex="0" data-help="A bigger batch in the background. Takes ${esc(hw.limits.fifty)} on this computer. Keep searching goes at half speed while it runs." aria-label="About the daily batch">i</span>${fifty ? ' <span class="ktag ok">Running now</span>' : ''}</div>
      ${fifty && fiftyJob ? `<div class="kf1">${kRing2(fiftyJob.total ? fiftyJob.done / fiftyJob.total : 0, 56, 6, Math.round(fiftyJob.total ? fiftyJob.done / fiftyJob.total * 100 : 0) + '%', fiftyJob.done + ' of ' + fiftyJob.total + ' done')}<span><b>${fiftyJob.done} of ${fiftyJob.total} photos searched</b><span>${fiftyJob.left ? 'About ' + fiftyJob.left + ' left' : 'Finishing up'} · <a href="#searches">See it in All searches</a></span></span></div>`
      : `<div class="kf1">${kSq(KC.blue, KI.cal, 44)}<span><b>${esc(nextStart)}</b><span>${k.fiftyAuto ? 'Starts by itself on weekdays · ' : ''}${k.perDay} photos · ${k.fiftyWhich === 'first' ? 'Never searched first' : 'Usual order'}</span></span></div>`}
      <p class="kmuted gl-small">A bigger batch in the background. Takes ${esc(hw.limits.fifty)} on this computer. Keep searching goes at half speed while it runs.</p>
      <div class="kf2"><button class="btn primary kbtn big" data-act="fifty"${fifty ? ' disabled data-why="The daily batch is already running. It carries on by itself."' : ''}>${KI.play}Start the batch now</button><button class="btn kbtn" data-act="keeptab" data-v="settings">${KI.tune}Change</button></div></section>`;
    let extras = '';
    if (typeof ntKeepExtraRows === 'function') {
      const ex = await ntKeepExtraRows(), look = { credit: [KC.purple, KI.credit], watch: [KC.teal, KI.eye], library: [KC.blue, KI.search] };
      extras = `<section class="card kextra" id="keepExtras"><div class="kh2">Extra searches <span class="kfaint">Between photo searches</span><a href="#stats">7 and 30 days ›</a></div>
        ${ex.map(r => `<a class="kxr" href="${r.href}" title="Last 7 days: ${esc(r.work)}">${kSq(look[r.k][0], look[r.k][1], 32)}<span class="kn1"><b>${esc(r.name)}</b><span>${r.now}</span></span><span class="kxn"><b class="num">${r.found.toLocaleString()}</b><span>found · ${r.mins.toLocaleString()} min</span></span>${KI.chev}</a>`).join('')}
        </section>`;
    }
    body = `<div class="kgrid now"><div class="kga">${hero}</div><div class="kgb">${sites}</div></div>${tiles}<div class="kgrid now2"><div class="kga">${recent}</div><div class="kgb kstack">${fiftyCard}${extras}</div></div>`;
  }

  // ================================================================ PROGRESS
  if (TAB === 'progress') {
    const goalTag = !F.never ? ['ok', 'Every photo searched once'] : !goal ? ['acc', 'In progress'] : goal.done ? ['ok', 'Goal met'] : goal.onTrack ? ['ok', 'On track'] : ['warn', 'Behind your goal'];
    const goalLine = !goal ? `<div class="kgoal none">${KI.goal}<span>No goal date set. Set one and PageProof works out the pace for you.</span><a data-act="keeptab" data-v="settings" href="#keep?tab=settings">Set a goal</a></div>`
      : `<div class="kgoal${goal.done || goal.onTrack ? ' ok' : ''}">${KI.goal}<span><b>Goal: ${esc(kDay(k.goal))}.</b> ${goal.done ? 'Every photo has had its first search.' : goal.onTrack ? `${goal.never.toLocaleString()} photos to go, about ${goal.perDay.toLocaleString()} a work day.` : `${goal.never.toLocaleString()} photos to go is too many for that date at the fastest safe pace. At that pace it is done about ${esc(kDay(goal.eta))}. The daily batch helps catch up.`}</span><a data-act="keeptab" data-v="settings" href="#keep?tab=settings">Change goal</a></div>`;
    const firstCard = `<section class="card kfirst" id="firstBox">
      <div class="kfl">${kRing2(F.total ? F.done / F.total : 1, 196, 14, pct + '%', pct + '% searched once')}<span class="kfaint">searched once</span></div>
      <div class="kfm">
        <div class="kh2" style="margin:0">Every photo searched once <span class="ktag ${goalTag[0]}">${goalTag[1]}</span></div>
        <div class="kbigline"><b class="num">${F.done.toLocaleString()}</b><span class="num">of ${F.total.toLocaleString()} photos searched at least once</span>${F.rest ? `<span class="kfaint num" id="restNote" title="Frames of big shoots that look almost the same as their lead frame (Smart big shoots). They have no search of their own.">· ${F.rest.toLocaleString()} resting in big shoots, not counted</span>` : ''}</div>
        <div class="klane"><span class="kll">Google</span><span class="kbar2"><i style="width:${F.total ? F.done / F.total * 100 : 100}%"></i></span><span class="kfaint num">${pct}%${by && by !== 'Done' ? ' · done about ' + esc(bare(by)) : ''}</span></div>
        <div class="klane" id="quickRow"><span class="kll">Quick look ${kInfo('Yandex and Bing give every photo a quick look first, in their own lane, so nothing waits months for a first check. A photo counts as searched once when Google has searched it too. A copy found in a quick look sends the photo to Google next.')}</span><span class="kbar2 q"><i style="width:${F.total ? q / F.total * 100 : 100}%"></i></span><span class="kfaint num">${q.toLocaleString()} of ${F.total.toLocaleString()} · ${qpct}% · Yandex + Bing${qby && qby !== 'Done' ? ' · all by ' + esc(bare(qby)) : ''}</span></div>
        ${store.fcShoots && store.fcShoots.total ? `<div class="klane" id="shootRow"><span class="kll">Shoots ${kInfo('Every shoot gets a first look: 2 photos of every shoot (one folder, one day) are searched before the rest of that shoot. A first search that finds the same photo sends the rest of its shoot next.')}</span><span class="kbar2 s"><i style="width:${store.fcShoots.looked / store.fcShoots.total * 100}%"></i></span><span class="kfaint num">${store.fcShoots.looked.toLocaleString()} of ${store.fcShoots.total.toLocaleString()} shoots looked at · ${Math.floor(store.fcShoots.looked / store.fcShoots.total * 100)}%</span></div>` : ''}
        ${goalLine}
      </div>
      <div class="kfr">
        ${[[KC.blue, KI.photo, F.never.toLocaleString(), 'never searched yet', ''],
          [KC.purple, KI.gauge, sp.days ? Math.round(sp.full).toLocaleString() : '—', sp.days ? 'photos searched a day this week (+' + Math.round(sp.quick).toLocaleString() + ' quick looks) · ' + F.week.toLocaleString() + ' first searches in 7 days' : 'photos a day: shown after the first day of searching', 'speedStat'],
          [KC.teal, KI.cal, esc(bare(by) || '—'), by === 'Done' ? 'new photos join by themselves' : by ? 'all done at this pace' : 'turn on Keep searching for a date', ''],
          [KC.grey, KI.info, F.cant.toLocaleString(), 'can\'t be searched (POOL, TIFF, HEIC, broken)' + (F.cant ? ' · <a href="#skipped">See them</a>' : ''), '']]
          .map(([c, i, b, x, id]) => `<div class="kmini"${id ? ` id="${id}"` : ''}>${kSq(c, i, 32)}<span><b class="num">${b}</b><span>${x}</span></span></div>`).join('')}
      </div>${await kHoursPick(k, F, rate, share)}</section>`;
    // Smart big shoots (4.125): what rests, and about how much searching it saves.
    const BIG = (await FC.meta.get('bigShoots').catch(() => null)) || null;
    const bigCard = BIG && BIG.shoots && BIG.shoots.length ? (() => {
      const tot = BIG.shoots.reduce((a, x) => a + x.n, 0) || 1, saved = sp.days && sp.full > 0 ? BIG.rest / sp.full : 0;
      return `<section class="card kbigc" id="keepBig" style="padding:18px 20px;display:flex;flex-direction:column;gap:12px"><div class="kh2" style="margin:0">${kSq(KC.blue, KI.photo, 28)}Big shoots <span class="ktag acc">Smart</span><span class="kfaint" style="font-weight:400">shoots with ${BIG.bigFrom || 100}+ photos${BIG.bigLeads > 1 ? ' · ' + BIG.bigLeads + ' lead frames per set' : ''}</span></div>
        <div class="kbig"><div><b>${BIG.shoots.length.toLocaleString()}</b><span>big shoots</span></div><div><b>${BIG.rest.toLocaleString()}</b><span>frames resting</span></div><div><b>${BIG.leads.toLocaleString()}</b><span>lead frames</span></div><div><b>${BIG.likely.toLocaleString()}</b><span>likely frames</span></div>${saved >= 0.5 ? `<div><b>≈ ${Math.round(saved).toLocaleString()} ${Math.round(saved) === 1 ? 'day' : 'days'}</b><span>of searching saved at your pace</span></div>` : ''}</div>
        <div class="kbigbar" role="img" aria-label="${BIG.leads} lead frames, ${BIG.likely} likely frames, ${BIG.rest} resting"><i style="width:${BIG.leads / tot * 100}%;background:var(--accent)"></i><i style="width:${BIG.likely / tot * 100}%;background:var(--ok)"></i></div>
        <div class="kbigt"><div class="r h"><span>Shoot</span><span>Frames</span><span>Searched</span><span>Resting</span></div>${BIG.shoots.slice(0, 8).map(b => `<div class="r"><span><b>${esc(b.folder)}</b> · <a href="#photos?client=${encodeURIComponent(b.client)}">${esc(b.client)}</a></span><span class="num">${b.n.toLocaleString()}</span><span>${b.mode === 'all' ? 'Every frame (switched off)' : plural(b.leads, 'lead') + ' + ' + b.likely.toLocaleString() + ' likely'}</span><span class="num">${b.rest.toLocaleString()}</span></div>`).join('')}</div>
        ${BIG.shoots.length > 8 ? `<span class="kfaint">and ${(BIG.shoots.length - 8).toLocaleString()} more</span>` : ''}
        <span class="kfaint">Resting frames get one quick look a year with Yandex and Bing only, so a copy can't hide for ever. A copy found for a lead frame wakes its set. Change it per client on Clients and photos (Big shoots). <a class="klink" href="#bigtest">Test it on a folder ›</a></span></section>`; })() : '';
    const grp = [...((G.hot || [0, 0])[1] ? [['Had a Stolen copy, Popular or Published', G.hot, 'Every 7 days · 1 in 10 Google searches']] : []), ['⚑ High priority and ★ priority clients', G.top, 'Every 3 to 7 days'], ['Newest photos', G.recent, 'Every month · this and last quarter'], ['This year', G.year, 'Every 6 months'], ['Older photos', G.older, 'Once a year']];
    const fresh = `<section class="kfresh" id="keepFresh"><div class="kh2 out">Kept up to date <span class="kfaint">${cov.quiet.toLocaleString()} quiet photos are searched less often · ${cov.doubles.toLocaleString()} doubles go with their twin</span></div>
      <div class="k4${grp.length > 4 ? ' k5' : ''}">${grp.map(([l, [a, b], x]) => `<div class="card kgr">${kRing2(b ? a / b : 1, 92, 9, (b ? Math.round(a / b * 100) : 100) + '%', l + ': ' + a + ' of ' + b + ' up to date')}<span><b>${l}</b><span class="kfaint">${x}</span><span class="kfaint num">${a.toLocaleString()} of ${b.toLocaleString()} up to date</span></span></div>`).join('')}</div></section>`;
    const YR = FC.yearRates(store.fcYears && store.fcYears.years), yearsOn = YR.enough && k.yearMix !== 'newest';
    const shared = `<section class="card kshare" id="keepShare"><div class="kh2">How the searches are shared</div>
      ${F.never ? `<div class="kln"><span class="kll">Google</span><div class="ksb sharebar" role="img" aria-label="Google: High priority first, then 1 in 10 searches for photos with a Stolen copy, Popular or Published ones that are due, ${yearsOn ? 'the rest for never-searched photos' : '1 in ' + share + ' for never-searched photos of every year, the rest for the newest photos'}"><span class="s1" style="flex:none">⚑ High first</span>${yearsOn ? '<span class="s2" style="flex:1">Never searched</span>' : `<span class="s2" style="flex:1">1 in ${share}: never searched</span><span class="s3" style="flex:${share - 1}">The rest: newest photos first</span>`}<span class="s4" style="flex:none" title="Photos with a Stolen copy, Popular and Published photos: every 7 days">1 in 10: Stolen before</span></div></div>
      <div class="kln"><span class="kll">Yandex + Bing</span><div class="ksb sharebar" id="quickLane" role="img" aria-label="Yandex and Bing: a quick look at every never-searched photo first, then re-searches"><span class="s4" style="flex:${Math.max(1, F.total - q)}">Quick look at never-searched</span><span class="s3" style="flex:${Math.max(1, Math.round(F.total / 6))} 0 auto">then re-searches</span></div></div>
      <p class="kmuted">The two lanes run side by side. ${yearsOn ? 'Inside each client, 1 of every 3 first searches is a newest photo and 2 come from the years that find copies.' : 'Inside each client, 2 of every 3 first searches are its newest photos and 1 comes from a random older year.'}</p>`
      : '<p class="kmuted">Every photo has had its first search, so all searches go to keeping photos up to date. When new photos arrive, they get their share again.</p>'}
      ${yearsOn && F.never ? '' : `<div class="kshset"><span class="kfaint">Share for never-searched photos: <b>1 in ${share}</b> · <a href="#keep?tab=settings">Change it in Settings</a></span></div>`}${F.never ? kYears(k, YR, store.fcDays) : ''}</section>`;
    const order = `<section class="card korder" id="keepOrder"><div class="kh2">Which photos go first</div><ol>
      ${[[KC.red, KI.flag, '⚑ High priority photos', 'Next in line, then every 3 days'], [KC.amber, KI.star, '★ Priority clients', 'Right after · 1 in 5 first searches goes to the other clients'], yearsOn && F.never ? [KC.blue, KI.sun, 'Never-searched photos', '2 in 3 from the years that find copies, 1 in 3 newest'] : [KC.blue, KI.sun, 'Newest photos', 'By year, quarter and day'], [KC.purple, KI.star, 'Stolen before, Popular, Published', 'Every 7 days, with 1 in 10 searches of their own'], [KC.teal, KI.clock, 'Everything else', 'The longest-waiting first'], [KC.grey, KI.week, 'Quiet photos', 'Last'], [KC.grey, KI.photo, 'Resting frames of big shoots', 'One quick look a year']].map(([c, i, b, x], j) => `<li><span class="kon">${j + 1}</span>${kSq(c, i, 30)}<span><b>${b}</b><span>${x}</span></span></li>`).join('')}</ol>
      ${yearsOn ? '' : `<p class="kmuted">On top of that, 1 in ${share} searches goes to a photo that was never searched, until there are none left.</p>`}</section>`;
    const days = Object.entries(store.fcDays || {}).filter(([, v]) => v && (v.full || v.quick)).sort(([a], [b]) => a.localeCompare(b)).slice(-7);
    const mx = Math.max(1, ...days.map(([, v]) => Math.max(v.full || 0, v.quick || 0)));
    const dkey = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
    const week = `<section class="card kweek" id="keepWeek"><div class="kh2">Last 7 days of searching <span class="kfaint">Full searches, quick looks and new copies found</span><span class="klegend"><i class="g"></i>Google searches<i class="q"></i>Quick looks<i class="c"></i>New copies</span></div>
      ${days.length ? `<div class="kchart" style="grid-template-columns:repeat(${days.length},1fr)">${days.map(([d, v]) => `<div class="kday"><div class="kbars"><span class="g" style="height:${(v.full || 0) / mx * 100}%"><em>${(v.full || 0).toLocaleString()}</em></span><span class="q" style="height:${(v.quick || 0) / mx * 100}%"><em>${(v.quick || 0).toLocaleString()}</em></span></div><span class="kc">${v.found != null ? v.found.toLocaleString() + ' new' : '&nbsp;'}</span><span class="kd">${d === dkey ? 'Today' : esc(new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }))}</span></div>`).join('')}</div>`
      : '<p class="kmuted">Shown after the first day of searching.</p>'}${await kPauseCost(store)}</section>`;
    body = `${firstCard}${bigCard}${fresh}<div class="kgrid two">${shared}${order}</div>${week}
      <p class="kfaint" style="margin:0">New photos you add to Google Drive are picked up within the hour and join the never-searched photos by themselves.</p>`;
  }

  // ================================================================ CLIENTS
  if (TAB === 'clients') {
    const cf = ['all', 'pri', 'open'].includes(state.keepCf) ? state.keepCf : 'all', sort = state.keepSort || 'low', qq = (state.keepQ || '').toLowerCase();
    const sorts = { low: (a, b) => a.d / a.t - b.d / b.t || b.left - a.left, high: (a, b) => b.d / b.t - a.d / a.t || a.left - b.left, name: (a, b) => a.name.localeCompare(b.name), left: (a, b) => b.left - a.left };
    const list = rows.filter(r => cf === 'pri' ? r.pri : cf === 'open' ? r.left > 0 : true).sort(sorts[sort] || sorts.low);
    const doneN = rows.filter(r => r.left <= 0).length;
    body = `<div class="kclhead"><label class="ksearch">${KI.search}<input type="search" id="keepQ" placeholder="Find a client" aria-label="Find a client" value="${esc(state.keepQ || '')}"></label>
      ${kSeg('Which clients', 'keepcf', [['all', `All <span>${rows.length}</span>`], ['pri', `★ Priority <span>${rows.filter(r => r.pri).length}</span>`], ['open', `Not done <span>${rows.length - doneN}</span>`]], cf)}<span class="sp"></span>
      <label class="ksort"><span class="kfaint">Sort</span><select data-act="keepsort" aria-label="Sort clients">${[['low', 'Lowest first'], ['high', 'Highest first'], ['left', 'Most left to search'], ['name', 'Name A to Z']].map(([v, l]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <section class="card kcl" id="firstClients">${list.length ? `<div class="kch"><span>Client</span><span>Searched once</span><span></span><span>Never searched</span><span>Can't search</span><span>Done by</span><span></span></div>
      ${list.map(r => { const db = firstDoneBy(r.need, rate); return `<a class="kcr" href="#photos" data-act="cphotos" data-v="${esc(r.name)}" data-name="${esc(r.name.toLowerCase())}"${qq && !r.name.toLowerCase().includes(qq) ? ' hidden' : ''}>${kAv(r.name)}<span class="kcn">${r.pri ? '<span class="kstar" title="Priority client">★</span>' : ''}<b>${esc(r.name)}</b></span><span class="num">${r.d.toLocaleString()} <span class="kfaint">of ${r.t.toLocaleString()}</span></span><span class="kbar2 sm${r.left <= 0 ? ' ok' : ''}"><i style="width:${r.d / r.t * 100}%"></i></span><span class="num">${r.left.toLocaleString()}</span><span class="num kfaint">${r.cant ? r.cant.toLocaleString() : '—'}</span><span>${r.left <= 0 ? '<span class="ktag ok">All searched once</span>' : esc(bare(db) || 'Turn on Keep searching')}</span>${KI.chev}</a>`; }).join('')}
      <p class="kmuted knone" id="keepNone" hidden>No client with that name.</p>`
      : `<p class="kmuted" style="padding:16px 24px">${rows.length ? 'No clients here.' : 'No photos yet.'}</p>`}</section>`;
  }

  // ================================================================ SETTINGS
  if (TAB === 'settings') {
    const row = (c, i, t, d, ctrl, extra = '', id = '') => `<div class="ksr2"${id ? ` id="${id}"` : ''}>${typeof i === 'string' && i.startsWith('<span class="keng') ? i : kSq(c, i, 36)}<span class="kn1"><b>${t}</b><span>${d}</span></span><span class="kctl2">${ctrl}</span>${extra}</div>`;
    const top = [60, 40, 30].includes(+k.ladderTop) ? +k.ladderTop : 40, nn = FC.LADDER.indexOf(top) + 1;
    const g = lad && lad.g ? lad.g : { step: 0 }, f = lad && lad.f ? lad.f : { step: 0 };
    const dropped = lad && lad.g && lad.g.day === new Date().toDateString() && lad.g.drops;
    const ladOn = k.ladder !== false;
    const ladder = pace !== 'Faster' ? '' : row(KC.purple, KI.step, 'Speed ladder', 'On Faster, it speeds up one step after every hour without a robot check. If Google asks "are you a robot?", it rests, then goes at the Steady pace (1 photo every ' + FC.PACE.Steady + ' minutes) for the rest of the day, and starts on Faster again the next morning. A blank Google page only slows it one step, and it speeds up again after the next calm hour.',
      `${ladOn ? `<span class="ktag ${dropped ? 'warn' : 'ok'}">Step ${g.step + 1} of ${nn}</span>` : '<span class="kfaint">Off: 1 photo every 2 min</span>'}${kSwitch('data-act="keepladder"', ladOn, 'Speed ladder')}`,
      ladOn ? `<div class="ksub"><div class="ladder kladder" role="img" aria-label="Speed step ${g.step + 1} of ${nn}">${FC.LADDER.slice(0, nn).map((sec, i) => `<span class="${i <= g.step ? 'on' : ''}" style="height:${30 + i * 70 / Math.max(1, nn - 1)}%"><small>${secWords(sec)}</small></span>`).join('')}</div>
        <span class="kmuted">Now: Google 1 photo every ${secWords(FC.gHeld(lad && lad.g) ? FC.PACE.Steady * 60 : FC.LADDER[g.step])}, Yandex and Bing every ${secWords(FC.LADDER[f.step] / 2)}. About ${Math.round(rate.googlePerDay).toLocaleString()} Google searches a day.${dropped ? ' Google asked "are you a robot" today, so it stays on the Steady pace until tomorrow morning.' : g.step < nn - 1 ? ' Next step after an hour with no robot check.' : ''}</span>
        <span class="kfastest"><span class="kfaint">Fastest step</span>${kSeg('Fastest step', 'laddertop', [[60, '60 s'], [40, '40 s'], [30, '30 s']], top)}</span></div>` : '', 'ladderBox');
    // 2026-12-07 (speed picks 1 and 3): Yandex and Bing's own speed (Faster has the ladder above),
    // and the close-crop second try with its own count.
    const fOn = k.fLadder !== false, fStep = Math.min(f.step, FC.FLADDER.length - 1);
    const fSecNow = fOn ? Math.min(FC.FLADDER[fStep], FC.PACE[pace] * 30) : FC.PACE[pace] * 30;
    const fLadder = pace === 'Faster' ? '' : row(KC.purple, KI.step, 'Yandex and Bing speed', 'Their quick looks speed up one step after every calm hour (90 s, 60 s, 45 s, 30 s). A robot check from either: they rest and come back two steps slower for the day. Google keeps your pace.',
      `${fOn ? `<span class="ktag ok">1 photo every ${secWords(fSecNow)}</span>` : `<span class="kfaint">Off: 1 photo every ${secWords(FC.PACE[pace] * 30)}</span>`}${kSwitch('data-act="keepfladder"', fOn, 'Yandex and Bing speed')}`, '', 'fLadderBox');
    const cr = store.fcCrop || {}, crK = FC.tryKinds(cr), crS = FC.tryShares(crK), crOn = k.crop !== false;
    const crBest = Object.entries(crK).filter(([, v]) => v.f > 0).sort((x, y) => y[1].f / y[1].t - x[1].f / x[1].t)[0];
    const cropRow = row(KC.blue, KI.search, 'Second tries', `When Google finds nothing, 1 in 10 of those photos gets one more try. Four kinds take turns, and the kind that finds the most gets more turns. ${plural(cr.tried || 0, 'try', 'tries')}, ${(cr.found || 0).toLocaleString()} found a copy.`,
      kSwitch('data-act="keepcrop"', crOn, 'Second tries'), !crOn ? '' : `<div class="ksub"><div class="ktry" role="table" aria-label="Second tries by kind"><b>Kind</b><b>Share of turns</b><b>Tried</b><b>Found</b><b></b>
        ${FC.TRY_KINDS.map(n => { const v = crK[n], sh = crS[n] || 0, bad = FC.tryBroken(v); return `<span title="${esc(TRY_WORDS[n][1])}">${TRY_WORDS[n][0]}</span><span class="ktrb" role="img" aria-label="${Math.round(sh * 100)}% of the turns"><i style="width:${Math.round(sh * 100)}%"></i></span><span class="num">${v.t.toLocaleString()}</span><span class="num">${v.f.toLocaleString()}</span><span>${bad ? '<span class="ktag warn" title="Google gave no results page for this kind several times, so it gets no more turns">Google does not answer it</span>' : crBest && crBest[0] === n ? '<span class="ktag ok">Best so far</span>' : v.t >= 50 && !v.f ? '<span class="ktag">Fewer turns</span>' : ''}</span>`; }).join('')}</div></div>`, 'cropBox');
    // Search pick 3: their picture is searched too when you mark a copy Stolen.
    const th = store.fcTheir || {};
    const theirRow = row(KC.red, KI.copies, 'Search with their version too', `When you mark a copy Stolen, their picture is searched once on each search site as well. Every find is still checked against your client's own photo, and you still answer it. ${th.tried ? `${plural(th.tried, 'version')} searched, ${plural(th.found || 0, 'new copy', 'new copies')} found.` : 'None searched yet. Your older Stolen copies get a turn too.'}`,
      kSwitch('data-act="keeptheir"', k.their !== false, 'Search with their version too'), '', 'theirBox');
    const minD = new Date(Date.now() + 864e5), min = minD.getFullYear() + '-' + String(minD.getMonth() + 1).padStart(2, '0') + '-' + String(minD.getDate()).padStart(2, '0');   // tomorrow here, not in UTC
    const gTag = !goal ? '' : goal.done ? '<span class="ktag ok">Goal met</span>' : goal.onTrack ? '<span class="ktag ok">On track</span>' : '<span class="ktag warn">Behind</span>';
    const gText = !goal ? 'Set a date and PageProof works out the pace for you, never faster than is safe.'
      : goal.done ? 'Every photo has had its first search, so the pace above is used again.'
      : goal.onTrack ? `${goal.never.toLocaleString()} photos to go, about ${goal.perDay.toLocaleString()} a work day: 1 photo every ${Math.round(goal.gap * 10) / 10} minutes. This replaces the pace above.`
      : `${goal.never.toLocaleString()} photos to go is too many for ${esc(kDay(k.goal))} at the fastest safe pace. At that pace it would be done about ${esc(kDay(goal.eta))}. PageProof goes as fast as is safe meanwhile.`;
    const hourOpts = Array.from({ length: 24 }, (_, h) => h), hl = h => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' });
    const hsel = (which, label) => `<select data-act="keepnum" data-v="${which}" aria-label="${label}">${hourOpts.map(h => `<option value="${h}" ${k[which] === h ? 'selected' : ''}>${hl(h)}</option>`).join('')}</select>`;
    const place = (await api.storage.local.get('ppSearchPlace').catch(() => ({}))).ppSearchPlace === 'pinned' ? 'pinned' : 'window';
    const acct = await keepAcctInfo();
    const engOn = ((store.rsSettings || {}).engines) || {};
    body = `<div class="kgrid two kset">
      <div class="kcol">
        <div class="kgh">Speed</div>
        <section class="card kgroup">
          ${row(KC.blue, KI.gauge, 'Pace', `Gentle: 1 photo every ${FC.PACE.Gentle} min · Steady: every ${FC.PACE.Steady} min · Faster: every ${FC.PACE.Faster} min${pace !== k.pace ? `<br>Your computer is ${esc(hw.level)}, so it goes ${pace}. <a href="#computer">Computer check</a>` : ''}`, kSeg('Pace', 'keepset', Object.entries(FC.PACE).map(([p, m]) => [p, p, '1 photo every ' + m + ' minutes']), k.pace, p => 'pace|' + p))}
          ${ladder}
          ${fLadder}
          ${row(KC.teal, KI.goal, 'Goal: every photo searched once by', gText, `${gTag}<input type="date" class="kdate" min="${min}" value="${esc(k.goal || '')}" data-act="keepgoal" aria-label="Goal date">${k.goal ? '<button class="btn kbtn" data-act="keepgoaloff">No goal</button>' : ''}`, '', 'goalBox')}
        </section>
        <div class="kgh">When</div>
        <section class="card kgroup">
          ${row(KC.amber, KI.clock, 'Hours', 'Searches only run inside these hours', kSeg('Hours', 'keepset', [['work', 'Work hours'], ['all', 'All day and night']], k.hours, h => 'hours|' + h))}
          ${k.hours === 'work' ? row(KC.amber, KI.sun, 'From and to', 'Your work hours', `${hsel('from', 'From')}<span class="kfaint">to</span>${hsel('to', 'To')}`) + row(KC.amber, KI.week, 'Weekdays only', 'No searching on Saturday and Sunday', kSwitch('data-act="keepwd"', k.weekdays, 'Weekdays only')) : ''}
        </section>
        <div class="kgh">Search sites</div>
        <section class="card kgroup" id="keepEngines">
          ${[['google', 'Full search. A photo counts as searched once after Google'], ['yandex', 'Quick look lane, good at faces and crops'], ['bing', 'Quick look lane, finds news and shop sites']].map(([e, d]) => row('', `<span class="keng big ${KENG[e][0]}" aria-hidden="true">${KENG[e][1]}</span>`, esc(FC.ENGINE_NAME[e]), d, kSwitch(`data-act="keepeng" data-v="${e}"`, engOn[e] !== false, FC.ENGINE_NAME[e]))).join('')}
        </section>
      </div>
      <div class="kcol">
        <div class="kgh">Where and what</div>
        <section class="card kgroup">
          ${''/* 2026-12-02 (Ben): Where searches run and Read account details live only in Settings › Searching */}
          ${cropRow}
          ${theirRow}
          ${row(KC.teal, KI.search, 'Whole library check', esc(libText(lib, k)), kSwitch('data-act="keeplib"', k.libCheck !== false, 'Whole library check'))}
          ${k.libCheck !== false ? row(KC.teal, KI.photo, 'Also read photos without a small preview', esc(libFullText(lib, k, store.fcLibFull)), kSwitch('data-act="keeplibfull"', k.libFull !== false, 'Also read photos without a small preview'), '', 'keepLibFull') : ''}
          ${row(KC.green, KI.share, 'Share for never-searched photos', k.yearMix !== 'newest' && FC.yearRates(store.fcYears && store.fcYears.years).enough ? 'Not used now: with “Years that find copies” on (Progress), about 9 in 10 searches go to never-searched photos' : '⚑ High priority photos always go first', kSeg('Share for never-searched photos', 'firstshare', [[4, '1 in 4'], [3, '1 in 3'], [2, '1 in 2']], share))}
          ${row(KC.green, KI.search, 'Open blocked news pages in a quiet tab', 'When a website turns PageProof\'s background reader away, the page is opened once in a quiet tab of your own browser, up to ' + PP_CANT.DAY_MAX + ' a day. If the site asks "are you a robot?", the tab closes and that site is left alone for the day.', kSwitch('data-act="keepquiet"', k.quietPages !== false, 'Open blocked news pages in a quiet tab'), '', 'keepQuiet')}
        </section>
        <div class="kgh">Daily batch</div>
        <section class="card kgroup">
          ${row(KC.blue, KI.num, 'How many', 'A bigger batch, in the background', `<select data-act="keepnum" data-v="perDay" aria-label="How many photos">${[10, 25, 50, 75, 100].map(n => `<option value="${n}" ${k.perDay === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}
          ${row(KC.blue, KI.list, 'Which photos', `<strong>Usual order:</strong> the photos Keep searching would do next, with 1 in ${share} never searched before.<br><strong>Never searched first:</strong> only photos never searched yet, until none are left.<br>⚑ High priority photos always go first.`, kSeg('Which photos', 'fiftywhich', [['next', 'Usual order'], ['first', 'Never searched first']], k.fiftyWhich === 'first' ? 'first' : 'next'))}
          ${row(KC.blue, KI.cal, 'Start by itself every weekday', 'Keep searching goes at half speed while it runs', `<input type="time" class="kdate" value="${esc(k.fiftyTime)}" data-act="keeptime" aria-label="Start time">${kSwitch('data-act="keepauto"', k.fiftyAuto, 'Start by itself every weekday')}`)}
        </section>
      </div></div>`;
  }

  const hd = head('Copies found', 'Keep searching', '', '').replace('<div class="head">', '<div class="head rvhead">');
  return `${hd}<div class="rvn kpn" data-tab="${TAB}">${ctl}${bars}${body}</div>`;
};
V.keep.guard = V.found.guard;
V.keep.after = () => {
  const i = document.getElementById('keepQ');
  if (!i) return;
  // Find a client: rows are shown and hidden in place, so typing is never interrupted.
  i.oninput = () => {
    state.keepQ = i.value;
    const q = i.value.trim().toLowerCase();
    let n = 0;
    for (const r of document.querySelectorAll('#firstClients .kcr')) { const hit = !q || r.dataset.name.includes(q); r.hidden = !hit; if (hit) n++; }
    const none = document.getElementById('keepNone'); if (none) none.hidden = n > 0;
  };
};
Object.assign(ACTS, {
  keeptab: v => {
    state.keepTab = KEEP_TABS.includes(v) ? v : 'now';
    history.replaceState(null, '', '#keep' + (state.keepTab === 'now' ? '' : '?tab=' + state.keepTab));
    render(true).then(() => window.scrollTo(0, 0));
  },
  keepcf: v => { state.keepCf = v; render(true); },
  keepsort: (v, el) => { state.keepSort = el.value; render(true); },
  // A search site on or off, for every search (the same switches as on New search). One always stays on.
  keepeng: async (v, el) => {
    const s = (await api.storage.local.get('rsSettings')).rsSettings || {};
    const eng = { google: true, yandex: true, bing: true, ...(s.engines || {}) };
    eng[v] = !!el.checked;
    if (!Object.values(eng).some(Boolean)) { toast('One search site has to stay on.'); return render(true); }
    await api.storage.local.set({ rsSettings: { ...s, engines: eng } });
    toast((FC.ENGINE_NAME[v] || v) + (el.checked ? ' is on.' : ' is off. No photo is searched there until you turn it on again.'));
    render(true);
  },
});

// Pause for a while (big batch #3): Pause opens a short menu of how long.
function kPauseMenu(cls = 'btn kbtn') {
  return `<details class="ddw kpausew"><summary class="${cls} ddb" aria-label="Pause searching">${KI.pause}Pause <span class="caret">▾</span></summary><div class="ddm" role="menu"><div class="kpm-h">Pause searching for</div>${FC.PAUSE_CHOICES.map(([v, l]) => `<button role="menuitem" data-act="keeppausefor" data-v="${v}">${l}${v === 'away' ? '<small>Starts again after 5 minutes without mouse or keys</small>' : ''}</button>`).join('')}</div></details>`;
}
