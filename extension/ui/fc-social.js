// Copies found › Social media (4.9): copies on social sites are about the ACCOUNT that posted
// them. Stolen, Hide, Approve and "stolen before" all work per account, the account is found
// even when the link doesn't show it, and the live page preview gives way to "The post".
// Loaded after ui/fc-found.js (uses its state, FCD, LIST, HIST, answers and toasts).
Object.assign(state, { fTab: 'web', tabSaved: {}, fPlat: 'Any', fAcct: '', sView: 'copies', acctEdit: '', fVer: 'Any', fFol: 'Any', fType: 'Any', fCountry: 'Any', aSort: 'stolen', fGov: false, fPerson: false });
// 4.24 : government accounts are hidden unless "Show government" is on (remembered).
api.storage.local.get(['ppShowGov', 'ppShowPerson']).then(st => { if (st && st.ppShowGov) state.fGov = true; if (st && st.ppShowPerson) state.fPerson = true; }).catch(() => {});

const isSoc = c => c.use === 'social';
const isXAcct = a => !!a && /^(x|twitter)\.com$/.test(a.plat || '');
// 4.30.1: details read before the viewer's own data was left out are not shown (they could be
// YOUR name and followers): X before 4.24, Instagram, Facebook, Threads and TikTok before 4.30.1.
// Those accounts are read again by themselves.
const isMetaAcct = a => !!a && /^(instagram\.com|facebook\.com|threads\.net|threads\.com|tiktok\.com)$/.test(a.plat || '');
const staleInfo = (i, a) => !!i && i.ok && ((isXAcct(a) && !i.v) || (isMetaAcct(a) && (i.v || 0) < 4));
const inTab = c => (state.fTab === 'social') === isSoc(c);
const platOf = c => PP_SOCIAL.platform(c.site);
const platBadge = (c, size = 20) => { const p = platOf(c); return `<span class="plat" style="--pc:${p.color};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.45)}px" title="${esc(p.name)}" aria-label="${esc(p.name)}">${esc(p.short)}</span>`; };
const KIND_WORD = { post: 'post', reel: 'reel', video: 'video', short: 'short', story: 'story', pin: 'pin', photo: 'photo' };
const postWord = c => platOf(c).name + ' ' + (KIND_WORD[PP_SOCIAL.postKind(c.url)] || 'post');
const FROM = { link: 'the link itself', short: 'the short link\'s real address', public: 'the site\'s public post info', page: 'the post page\'s own info', browser: 'the post opened in your browser', you: 'you typed it' };
const sureTag = a => a.from === 'you' ? '<span class="tag grey">set by you</span>' : a.sure === 'likely' ? '<span class="tag warn" title="Read from the page\'s text. Check it once.">likely</span>' : '<span class="tag blue">sure</span>';
// The key used to count and remember an account, with linked accounts (the same person) folded together.
// 4.24 : the account's real name ("Matt Thibodeau") leads, with the handle or number from
// the link ("61580282979353", "channel/UC...") smaller beside it. The name comes from the profile.
function acctName(a) {
  if (!a) return '';
  const i = FCD && FCD.acctInfo && FCD.acctInfo[a.key];
  const n = String((i && i.ok && i.name && !staleInfo(i, a) && i.name) || a.name || '').trim();
  const plain = s => String(s || '').toLowerCase().replace(/^@/, '').replace(/[\s._-]/g, '');
  return n && plain(n) !== plain(PP_SOCIAL.bareName(a)) && plain(n) !== plain(a.handle) ? n : '';
}
const acctHtml = (a, cls = '') => { const n = acctName(a); return n ? `<b class="${cls}">${esc(n)}</b> <span class="ahandle">${esc(a.handle)}</span>` : `<b class="${cls}">${esc(a.handle)}</b>`; };
const acctText = a => { const n = acctName(a); return n ? n + ' (' + a.handle + ')' : a.handle; };
const acctGroup = key => (FCD && FCD.acctLinkOf && FCD.acctLinkOf.get(key)) || key;

// The tab state: each tab keeps its own filters.
const TAB_KEYS = ['fFilter', 'fq', 'fWhen', 'fMatch', 'fYear', 'fQuarter', 'fPhoto', 'fView', 'fSort', 'fClient', 'fUse', 'fRisk', 'fCredit', 'fShop', 'fCo', 'fRepeat', 'fKnown', 'fOwner', 'fFresh', 'fPlat', 'fAcct', 'more', 'exp', 'sView', 'fVer', 'fFol', 'fType', 'fCountry'];
const TAB_START = { web: { fView: 'client' }, social: { fView: 'account' } };
function switchTab(t) {
  if (t === state.fTab) return;
  state.tabSaved[state.fTab] = Object.fromEntries(TAB_KEYS.map(k => [k, Array.isArray(state[k]) ? state[k].slice() : state[k]]));
  const base = { fFilter: 'New', fq: '', fWhen: 'any', fMatch: 'any', fYear: 'Any', fQuarter: 'Any', fPhoto: '', fSort: 'act', fClient: 'Any', fUse: 'Any', fRisk: 'Any', fCredit: 'Any', fShop: false, fCo: false, fRepeat: false, fKnown: '', fOwner: '', fFresh: false, fPlat: 'Any', fAcct: '', more: 250, exp: [], sView: 'copies', fVer: 'Any', fFol: 'Any', fType: 'Any', fCountry: 'Any' };
  Object.assign(state, base, TAB_START[t], state.tabSaved[t] || {});
  state.fTab = t; state.open = ''; state.picked = [];
}

// ---------------------------------------------------------------- what loadFC adds (accounts)
// Called by loadFC once the copies are read: every account, how often it was marked stolen,
// linked accounts, and "stolen before" counted per account (not per site) for social copies.
async function socIndex(copies) {
  const links = (await FC.meta.get('acctLinks')) || [];
  const linkOf = new Map();
  for (const g of links) for (const k of g) linkOf.set(k, g[0]);
  const accts = new Map();
  const touch = (a, c) => {
    const g = linkOf.get(a.key) || a.key;
    if (!accts.has(a.key)) accts.set(a.key, { acct: a, key: a.key, group: g, copies: [], stolen: [], clients: new Set(), site: c.site });
    return accts.get(a.key);
  };
  const stolenBy = new Map();      // group -> stolen copies (social posts and embedded posts on websites)
  for (const c of copies) {
    if (isSoc(c) && c.acct) {
      const e = touch(c.acct, c);
      if (c.status !== 'removed') e.copies.push(c);
      if (c.clientName) e.clients.add(c.clientName);
      if (c.status === 'stolen') { e.stolen.push(c); const g = e.group; if (!stolenBy.has(g)) stolenBy.set(g, []); stolenBy.get(g).push(c); }
    }
    // A website showing an embedded post you marked stolen counts against that post's account too.
    if (!isSoc(c) && c.status === 'stolen' && c.pf && Array.isArray(c.pf.embeds)) for (const a of c.pf.embeds) {
      const g = linkOf.get(a.key) || a.key;
      if (!stolenBy.has(g)) stolenBy.set(g, []); stolenBy.get(g).push(c);
    }
  }
  for (const c of copies) if (isSoc(c)) {
    if (!c.acct) { c.repeat = 0; continue; }
    const g = linkOf.get(c.acct.key) || c.acct.key;
    const xs = (stolenBy.get(g) || []).filter(x => x.id !== c.id);
    c.repeat = xs.length; c.repeatWho = c.acct.handle;
    c.repeatAt = xs.map(x => x.answered).filter(Boolean).sort();
  }
  const byName = new Map();
  for (const e of accts.values()) { const n = PP_SOCIAL.plainName(e.acct); if (n.length < 4) continue; if (!byName.has(n)) byName.set(n, []); byName.get(n).push(e); }
  const acctInfo = (await FC.meta.get('acctInfo')) || {};
  const acctType = (await FC.meta.get('acctType')) || {};     // 4.35: types set by hand
  return { accts, acctLinkOf: linkOf, acctLinks: links, byName, stolenBy, acctInfo, acctType };
}

// ---------------------------------------------------------------- the account's details (4.10)
// Followers, verified, account type, country and owner company, read from the profile page in
// your own browser by itself: once per account, again every 30 days, a failed read again after
// 3 days. One account at a time while PageProof is open. Nothing to type in.
// 4.24: details read before the X fixes are not shown for X (they could be the viewer's own
// followers and the site's footer); every account is read again once, the X ones first.
const infoOf = c => { const i = (c && c.acct && FCD && FCD.acctInfo && FCD.acctInfo[c.acct.key]) || null; return staleInfo(i, c.acct) ? null : i; };
const INFO_BUSY = new Set();
async function readAcctInfo(acct) {
  const t0 = Date.now(), r = await readAcctInfoNow(acct);
  if (r && typeof PP_STATS !== 'undefined') { PP_STATS.add('job.acct.n'); PP_STATS.add('job.acct.' + (r.ok && !r.failAt ? 'ok' : 'fail')); PP_STATS.time('job.acct', Date.now() - t0); }
  return r;
}
async function readAcctInfoNow(acct) {
  if (!acct || INFO_BUSY.has(acct.key)) return null;
  INFO_BUSY.add(acct.key);
  try {
    PP_SOCIAL.halt.on = false;
    // Entity finder pick 8: Instagram accounts with a Stolen copy also get "About this account" read.
    const ent = FCD && FCD.accts && FCD.accts.get(acct.key);
    const igAbout = acct.plat === 'instagram.com' && !!ent && ent.copies.some(x => x.status === 'stolen');
    // Improvement pick 7: X accounts with a Stolen copy get their "About this account" page read too.
    const xAbout = isXAcct(acct) && !!ent && ent.copies.some(x => x.status === 'stolen');
    const pages = await PP_SOCIAL.readProfile(acct, { igAbout, xAbout });
    // Paused or switched off half way: nothing is saved, so this account is read again after Resume.
    if (PP_SOCIAL.halt.on) return null;
    const f = PP_SOCIAL.profileFacts(acct, pages);
    acctReadStat(acct, pages, f);
    if (f.website && !f.shop) {
      const pf = await PP_CHECKS.readPage({ url: f.website, site: RS_SITE.of(f.website) }).catch(() => null);
      PP_SOCIAL.addShopSign(f, pf);
    }
    f.at = new Date().toISOString();
    const all = (await FC.meta.get('acctInfo')) || {};
    const was = all[acct.key];
    // A failed read keeps what was known before (with its date).
    all[acct.key] = f.ok ? f : { ...(was && was.ok ? was : {}), ok: !!(was && was.ok), failAt: f.at, at: was && was.ok ? was.at : f.at, tries: ((was && was.tries) || 0) + 1 };
    if (igAbout) { all[acct.key].igAboutTry = f.at; if (f.ok && pages.some(p => p.about)) all[acct.key].igAboutAt = f.at; else if (was && was.igAboutAt) all[acct.key].igAboutAt = was.igAboutAt; }
    if (xAbout) {
      const got = pages.some(p => p.kind === 'transparency' && /based in/i.test(PP_SOCIAL.xAboutText(p.text)));
      all[acct.key].xAboutTry = f.at;
      if (f.ok && got) all[acct.key].xAboutAt = f.at;
      // Not read this time: what X said before stands.
      else if (was && was.xAboutAt) { all[acct.key].xAboutAt = was.xAboutAt; if (was.country) all[acct.key].country = was.country; }
    }
    await FC.meta.set('acctInfo', all);
    if (FCD) FCD.acctInfo = all;
    FCD_STALE = true;
    return all[acct.key];
  } finally { INFO_BUSY.delete(acct.key); }
}
// 2026-12 (Ben: "can we check for this going forward?"): X changed its page and the reader
// quietly found nothing for weeks. Each profile page that DID load is counted per site, with
// the ones where no name (or, on X, no followers) could be found. When most come back blank,
// Home and Is everything working say the site may have changed its page (pp-report.js alerts).
const ACCT_STAT_SITES = { 'x.com': 'x', 'twitter.com': 'x', 'instagram.com': 'instagram', 'facebook.com': 'facebook', 'threads.net': 'threads', 'threads.com': 'threads', 'tiktok.com': 'tiktok', 'youtube.com': 'youtube', 'linkedin.com': 'linkedin' };
function acctReadStat(acct, pages, f) {
  if (typeof PP_STATS === 'undefined' || !acct || !Array.isArray(pages) || !pages.length) return;   // nothing loaded (paced, paused, blocked) is not counted
  const k = ACCT_STAT_SITES[acct.plat || ''] || 'other';
  const X = isXAcct(acct) ? (pages.find(p => p.x && p.x.name) || {}).x : null;
  // 2026-12-15: an account that is gone ("Couldn't find this account") is not a reader that broke.
  if (f && f.gone) { PP_STATS.add('acctread.' + k + '.gone'); for (const p of pages) delete p.html; return; }
  const blank = !f || !f.ok || !f.name || (isXAcct(acct) && (!X || f.followers == null));
  PP_STATS.add('acctread.' + k + '.n');
  if (blank) PP_STATS.add('acctread.' + k + '.blank');
  // 2026-12-10 (picks 1, 2, 14): the same per site for the self-checks, the "Not known" labels of
  // a page that did read, and the page itself when it came back blank.
  if (typeof PP_SELF !== 'undefined') {
    const prof = pages.find(p => p.kind === 'profile') || pages[0];
    PP_SELF.reader('profile', acct.url, blank, blank ? prof.html : '');
    if (!blank) { PP_SELF.label('type', acct.url, !f.type); PP_SELF.label('country', acct.url, !f.country); }
  }
  for (const p of pages) delete p.html;
}
// 4.35: Facebook accounts read before 4.35 are read once more (a person's profile shows a friends count).
// 2026-12: X accounts read before X's new page was understood (v < 7) are read once more.
const infoDue = (i, a) => !i || (i.ok && !i.v) || staleInfo(i, a) || (isXAcct(a) && (i.v || 0) < 7 && (!i.failAt || Date.now() - Date.parse(i.failAt) > 3 * 864e5)) || (i.ok && (i.v || 0) < 5 && !i.type && a && a.plat === 'facebook.com') || (i.ok ? Date.now() - Date.parse(i.at) > 90 * 864e5 && (!i.failAt || Date.now() - Date.parse(i.failAt) > 3 * 864e5) : Date.now() - Date.parse(i.failAt || i.at || 0) > 3 * 864e5);
let infoQueueOn = false;
// 4.30.2 : the reader only works while Keep searching is on, not paused, and inside its hours,
// one account a minute. Pause or Off closes its tab at once; Resume carries on with the next account.
// Keep searching's status shows how far it is ("Reading account details 12 of 80").
const INFO_GAP = () => globalThis.PP_INFO_GAP ?? 60000;   // the checks make it shorter
// Hard limits per site (4.30.2, the team lead: X stopped loading after many profiles in a row). X at most one
// profile every 2 minutes and 30 a day; other sites one a minute and 150 a day. Two empty pages in a
// row from a site (a block, a login wall, a page stuck on its logo) = that site is left alone for 6 hours.
const SITE_LIMIT = { x: { gap: 2 * 60000, day: 30 }, other: { gap: 60000, day: 150 } };
const acctSite = a => isXAcct(a) ? 'x' : String(a.plat || (a.key || '').split('/')[0] || 'other').replace(/^www\./, '');
const limitOf = site => SITE_LIMIT[site] || SITE_LIMIT.other;
async function siteLimits() {
  const L = (await api.storage.local.get('fcAcctLimits')).fcAcctLimits || {};
  const today = new Date().toDateString();
  for (const v of Object.values(L)) if (v.day !== today) { v.day = today; v.n = 0; }
  return L;
}
// When may this site be read next? 0 = now.
function siteWait(L, site) {
  // 4.64: a site that said "too many requests" (429) rests for everything in PageProof.
  const r429 = globalThis.PP_PACE ? PP_PACE.restUntil(site === 'x' ? 'x.com' : site) : 0;
  if (r429) return r429;
  const v = L[site]; if (!v) return 0;
  const lim = limitOf(site), now = Date.now();
  if (v.restUntil && v.restUntil > now) return v.restUntil;
  if (v.n >= lim.day) { const t = new Date(); t.setHours(24, 0, 0, 0); return +t; }
  const gap = globalThis.PP_SITE_GAP ?? lim.gap;
  return v.last && now - v.last < gap ? v.last + gap : 0;
}
async function siteNote(site, ok) {
  const L = await siteLimits();
  const v = L[site] || (L[site] = { day: new Date().toDateString(), n: 0 });
  v.n++; v.last = Date.now();
  v.empty = ok ? 0 : (v.empty || 0) + 1;
  if (v.empty >= 2) { v.restUntil = Date.now() + 6 * 3600000; v.empty = 0; if (typeof PP_STATS !== 'undefined') PP_STATS.add('limit.rest.' + (PP_STATS.siteName(site) || site.replace(/[^a-z]/g, '') || 'other')); }
  await api.storage.local.set({ fcAcctLimits: L });
}
// Opening a copy whose account has no details yet reads them then (inside the site's limits).
async function acctOnOpen(c) {
  if (!c || !c.acct || INFO_BUSY.has(c.acct.key)) return null;
  const i = FCD && FCD.acctInfo && FCD.acctInfo[c.acct.key];
  if (i && !infoDue(i, c.acct)) return null;
  if ((await api.storage.local.get('ppAcctRead')).ppAcctRead === false) return null;
  const site = acctSite(c.acct);
  if (siteWait(await siteLimits(), site)) return null;
  const r = await readAcctInfo(c.acct).catch(() => null);
  if (r) await siteNote(site, !!r.ok);
  return r;
}
// Entity finder pick 8: a Stolen Instagram account whose "About this account" wasn't read yet (tried at most once a week).
const igAboutDue = (e, i) => e.acct.plat === 'instagram.com' && !!i && i.ok && !i.igAboutAt && !(i.igAboutTry && Date.now() - Date.parse(i.igAboutTry) < 7 * 864e5) && e.copies.some(x => x.status === 'stolen');
const xAboutDue = (e, i) => isXAcct(e.acct) && !!i && i.ok && !i.xAboutAt && !(i.xAboutTry && Date.now() - Date.parse(i.xAboutTry) < 7 * 864e5) && e.copies.some(x => x.status === 'stolen');
const infoSay = v => api.storage.local.set({ fcAcctRead: { ...v, beat: Date.now() } }).catch(() => {});
async function infoQueue() {
  if (infoQueueOn || !FCD) return;
  infoQueueOn = true;
  let done = 0;
  try {
    for (;;) {
      const st = await api.storage.local.get('ppAcctRead').catch(() => ({}));
      if (st.ppAcctRead === false) { await infoSay({ state: 'off' }); break; }
      if (!FCD) await loadFC();
      const info = FCD.acctInfo || {};
      // Accounts with new copies first, then the rest; each account once.
      // Only accounts with a copy still waiting for your answer (answered and removed ones are skipped;
      // opening a copy reads its account then, see acctOnOpen).
      const due = [...FCD.accts.values()].filter(e => !INFO_BUSY.has(e.key) && ((e.copies.some(x => x.status === 'new') && infoDue(info[e.key], e.acct)) || igAboutDue(e, info[e.key]) || xAboutDue(e, info[e.key])));
      if (!due.length) { await infoSay({ state: 'done', done }); break; }
      const ok = await FC.quietOK();
      if (!ok.ok) { infoHeld = true; await infoSay({ state: 'held', why: ok.why, done, total: done + due.length }); await infoWait(); continue; }
      // Sites that are resting or have had enough for today wait (their accounts stay due).
      const L = await siteLimits();
      const ready = due.filter(e => !siteWait(L, acctSite(e.acct)));
      if (!ready.length) {
        const until = Math.min(...due.map(e => siteWait(L, acctSite(e.acct))));
        const resting = [...new Set(due.map(e => acctSite(e.acct)).filter(x => (L[x] && L[x].restUntil > Date.now()) || (globalThis.PP_PACE && PP_PACE.resting(x === 'x' ? 'x.com' : x))))];
        infoHeld = true;
        if (typeof PP_STATS !== 'undefined') PP_STATS.add('limit.held.' + (resting.length ? 'resting' : 'limit'));
        await infoSay({ state: 'held', why: resting.length ? 'site' : 'limit', sites: resting, until: resting.length ? Math.min(...resting.map(x => siteWait(L, x))) : until, done, total: done + due.length });
        await infoWait(Math.max(5000, Math.min(until - Date.now(), 30 * 60000)));
        continue;
      }
      const todo = ready.sort((a, b) => (staleInfo(info[b.key], b.acct) ? 1 : 0) - (staleInfo(info[a.key], a.acct) ? 1 : 0) || b.copies.filter(x => x.status === 'new').length - a.copies.filter(x => x.status === 'new').length)[0];
      infoHeld = false;
      await infoSay({ state: 'reading', done, total: done + due.length, who: todo.acct.handle || '' });
      const r = await readAcctInfo(todo.acct).catch(() => null);
      if (r) { done++; await siteNote(acctSite(todo.acct), !!r.ok); }
      socRedrawSoon();
      await infoSay({ state: 'resting', done, total: done + due.length - (r ? 1 : 0), next: Date.now() + INFO_GAP() });
      await infoWait(INFO_GAP());
    }
  } finally { infoQueueOn = false; }
}
// 2026-12-10 (Ben's pick 3): the daily check for the social sites. Once a work day, while
// PageProof is open and Keep searching is on (in its hours, not paused), one famous public account
// per site is read the same way copies' accounts are, and two very old posts with a known date.
// A site whose name or followers can't be read, or whose post date is wrong, shows on Settings ›
// Health; two days in a row also gives a Windows notice. One page per site a day, inside the
// site's own limits. Nothing is clicked, followed or liked.
const SOCIAL_TEST = [
  { site: 'x', name: 'X', url: 'https://x.com/NASA' },
  { site: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/nasa/' },
  { site: 'facebook', name: 'Facebook', url: 'https://www.facebook.com/NASA' },
  { site: 'threads', name: 'Threads', url: 'https://www.threads.net/@nasa' },
  { site: 'tiktok', name: 'TikTok', url: 'https://www.tiktok.com/@nasa' },
  { site: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/@NASA' },
];
// Posts whose date never changes: YouTube's first video (Apr 23, 2005) and X's 20th post (Mar 21, 2006).
const SOCIAL_TEST_POSTS = [
  { site: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw', day: '2005-04-23' },
  { site: 'x', name: 'X', url: 'https://x.com/jack/status/20', day: '2006-03-21' },
];
const SOCIAL_TEST_WARMUP = () => globalThis.PP_SOCIAL_TEST_WARMUP ?? 5 * 60000;
const socialTestStart = Date.now();
function socialTestDue(t, now = new Date()) {
  if (t && t.off) return false;
  if ([0, 6].includes(now.getDay())) return false;
  if (Date.now() - socialTestStart < SOCIAL_TEST_WARMUP()) return false;
  return !t || !t.at || new Date(t.at).toDateString() !== now.toDateString();
}
// What one test account read: { ok, miss: ['name', 'followers'], check, n (pages read) }
function socialTestJudge(acct, pages) {
  if (!pages || !pages.length) return { ok: false, miss: ['page'], why: 'The page did not open' };
  const f = PP_SOCIAL.profileFacts(acct, pages);
  const miss = [];
  if (!f.name) miss.push('name');
  if (f.followers == null) miss.push('followers');
  return { ok: !miss.length, miss, check: !!f.verified, type: f.type || '', why: miss.length ? 'No ' + miss.join(', no ') + ' found' : '' };
}
// A post's date read in its tab: the day found (YYYY-MM-DD) or ''.
async function socialTestDate(tabId) {
  await api.scripting.executeScript({ target: { tabId }, files: ['postdate.js'] });
  const [r] = await api.scripting.executeScript({ target: { tabId }, func: () => globalThis.PP_POSTDATE ? PP_POSTDATE.readHere({}) : null });
  const got = r && r.result;
  if (!got || !got.found || !got.found.length) return '';
  const best = PP_POSTDATE.combine(got.found.filter(x => x.from !== 'link'));
  const ms = best && best.ms ? best.ms : (got.found.find(x => x.ms) || {}).ms;
  if (!ms) return '';
  const d = new Date(ms); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
}
let socialTestBusy = false;
async function socialTestMaybe(force) {
  if (socialTestBusy || typeof PP_SOCIAL === 'undefined' || !PP_SOCIAL.readProfile) return null;
  const st = await api.storage.local.get(['ppSocialTest', 'ppAcctRead']).catch(() => ({}));
  const t = st.ppSocialTest || {};
  if (!force && (!socialTestDue(t) || st.ppAcctRead === false)) return null;
  if (t.running && Date.now() - t.running < 20 * 60000) return null;      // another PageProof page is on it
  if (!force && !(await FC.quietOK()).ok) return null;
  socialTestBusy = true;
  PP_SOCIAL.halt.on = false;   // allowed now (a Pause earlier may have left it on)
  const res = {}, posts = {}, L = await siteLimits();
  try {
    await api.storage.local.set({ ppSocialTest: { ...t, running: Date.now() } });
    for (const s of SOCIAL_TEST) {
      if (PP_SOCIAL.halt.on) break;
      const acct = PP_SOCIAL.fromUrl(s.url);
      if (!acct) continue;
      const lim = acctSite(acct);
      if (siteWait(L, lim)) { res[s.site] = { ok: null, why: 'resting' }; continue; }
      let pages = [];
      try { pages = await PP_SOCIAL.readProfile(acct); } catch (e) { pages = []; }
      if (PP_SOCIAL.halt.on) break;
      const v = L[lim] || (L[lim] = { day: new Date().toDateString(), n: 0 }); v.n++; v.last = Date.now();
      res[s.site] = socialTestJudge(acct, pages);
      const prof = pages.find(p => p.kind === 'profile');
      if (!res[s.site].ok && prof && prof.html && typeof PP_SELF !== 'undefined') res[s.site].saved = await PP_SELF.saveProblem('daily-' + s.site, prof.html, { every: 20 * 3600000, data: true });
      for (const p of pages) delete p.html;
      if (typeof PP_STATS !== 'undefined') PP_STATS.add('selftest.social.' + s.site + '.' + (res[s.site].ok ? 'ok' : 'bad'));
    }
    for (const s of SOCIAL_TEST_POSTS) {
      if (PP_SOCIAL.halt.on) break;
      if (res[s.site] && res[s.site].ok === null) { posts[s.site] = { ok: null, why: 'resting' }; continue; }
      let tab;
      try {
        tab = await PP_SOCIAL.openQuiet(s.url);
        await new Promise(r => setTimeout(r, 3000));
        const day = await socialTestDate(tab.id);
        const off = day ? Math.abs(Date.parse(day) - Date.parse(s.day)) / 864e5 : Infinity;
        posts[s.site] = { ok: off <= 1, got: day, want: s.day, why: !day ? 'No date found' : off > 1 ? 'Read as ' + day + ', should be ' + s.day : '' };
        if (!posts[s.site].ok && typeof PP_SELF !== 'undefined') posts[s.site].saved = await PP_SELF.saveProblem('daily-' + s.site + '-post', await PP_SELF.pageOf(tab.id, 'date', s.url) || '', { every: 20 * 3600000, data: true });
      } catch (e) { posts[s.site] = { ok: null, why: e && e.paced ? 'resting' : 'The post did not open' }; } finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
    }
    await api.storage.local.set({ fcAcctLimits: L }).catch(() => {});
    // Two work days in a row with the same site failing: a Windows notice (once a day).
    const fails = { ...(t.fails || {}) };
    const bad = [...SOCIAL_TEST.filter(s => res[s.site] && res[s.site].ok === false).map(s => s.site), ...SOCIAL_TEST_POSTS.filter(s => posts[s.site] && posts[s.site].ok === false).map(s => s.site + '-post')];
    for (const k of Object.keys(fails)) if (!bad.includes(k)) delete fails[k];
    for (const k of bad) fails[k] = (fails[k] || 0) + 1;
    const twice = bad.filter(k => fails[k] >= 2);
    if (twice.length && api.notifications) {
      const names = [...new Set(twice.map(k => (SOCIAL_TEST.find(s => s.site === k.replace(/-post$/, '')) || {}).name || k))];
      api.notifications.create('ppSocialTest', { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: 'Daily check: ' + names.join(', ') + ' needs a look', message: 'Two days in a row PageProof could not read ' + names.join(' or ') + '\'s test account the usual way. The site may have changed its page. See Settings › Health.' }).catch(() => {});
    }
    const out = { at: Date.now(), res, posts, fails };
    await api.storage.local.set({ ppSocialTest: out });
    if (typeof PP_SELF !== 'undefined') PP_SELF.ran('social');
    return out;
  } finally {
    socialTestBusy = false;
    const now = (await api.storage.local.get('ppSocialTest').catch(() => ({}))).ppSocialTest;
    if (now && now.running) { delete now.running; await api.storage.local.set({ ppSocialTest: now }).catch(() => {}); }
  }
}
if (typeof location !== 'undefined' && /\/app\.html$/.test(location.pathname)) setInterval(() => { socialTestMaybe().catch(e => console.warn('PageProof daily social check:', e)); }, 10 * 60000);

// Waits (at most ms), and wakes early when Pause, Off or the hours change.
let infoWake = null, infoHeld = false;
const infoWait = (ms = 5 * 60000) => new Promise(r => { const t = setTimeout(go, ms); function go() { clearTimeout(t); infoWake = null; r(); } infoWake = go; });
api.storage.onChanged.addListener(ch => {
  if (!ch.fcPause && !ch.fcKeep && !ch.ppAcctRead) return;
  FC.quietOK().then(async ok => {
    const off = (await api.storage.local.get('ppAcctRead')).ppAcctRead === false;
    if (!ok.ok || off) PP_SOCIAL.stopQuiet();
    if (infoWake && infoHeld) infoWake();
    if (ok.ok && FCD) { infoQueue(); socQueue(); }
  }).catch(() => {});
});
// The filters on the Social media tab: Verified, Followers, Account type, Country.
const TYPES = ['Business', 'Creator', 'Organisation', 'Government', 'News or media', 'Fan page', 'Group', 'Person'];
// Kinds of check (4.24): paid = X blue / Meta Verified; gold = organisation X verified;
// grey = government; meta = Instagram/Facebook check (paid or earned look the same); yes = the
// site gave it (TikTok, YouTube...). 'blue' is the old single kind, read before 4.24.
const verOf = c => { const i = infoOf(c); if (!i || !i.ok || !i.verified) return 'nk'; return i.verified === 'blue' ? (isXAcct(c.acct) ? 'paid' : 'yes') : i.verified; };
const REAL_V = ['gold', 'grey', 'yes'];
// The check mark drawn the way the site draws it: a scalloped seal, coloured by kind.
const SEAL = (() => { let d = ''; for (let k = 0; k < 24; k++) { const a = Math.PI * 2 * k / 24 - Math.PI / 2, r = k % 2 ? 8.2 : 10; d += (k ? 'L' : 'M') + (12 + r * Math.cos(a)).toFixed(2) + ' ' + (12 + r * Math.sin(a)).toFixed(2); } return d + 'Z'; })();
const V_KIND = {
  paid: ['#1D9BF0', 'Paid check', 'Paid check (X Premium blue check or Meta Verified). Anyone can buy it, so it is not real verification.'],
  gold: ['#E2A90F', 'Verified organisation', 'Gold check: an organisation verified by X. Real verification.'],
  grey: ['#829AAB', 'Government', 'Grey check: a government or official account.'],
  meta: ['#0095F6', 'Meta check', 'Instagram and Facebook show the same check for paid Meta Verified and earned verification.'],
  yes: ['#20D5EC', 'Verified', 'Verified by the site itself (not bought).'],
};
const vIcon = (k, size = 15) => { const v = V_KIND[k]; if (!v) return ''; return `<svg class="vseal" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${SEAL}" fill="${v[0]}"/><path d="M7.6 12.3l3 3 5.8-6.4" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };
const vBadge = k => V_KIND[k] ? `<span class="vchk v-${k}" title="${esc(V_KIND[k][2])}">${vIcon(k)}${esc(V_KIND[k][1])}</span>` : '';
// 4.35: the type from everything known (PP_SOCIAL.kindOf): set by hand, government from the link or
// name even before the profile is read, the profile read, "just a person's name", LinkedIn /in/.
const kindOfC = c => c && c.acct ? PP_SOCIAL.kindOf(c.acct, infoOf(c), c.title, FCD && FCD.acctType && FCD.acctType[acctGroup(c.acct.key)]) : null;
const typeOf = c => { const k = kindOfC(c); return k && k.type ? k.type : 'nk'; };
const countryOfAcct = c => { const i = infoOf(c); return i && i.country ? i.country : 'nk'; };
const folOf = c => { const i = infoOf(c); return i && i.ok ? i.followers : null; };
function passAcct(c) {
  if (state.fVer !== 'Any') { const v = verOf(c); if (state.fVer === 'real' ? !REAL_V.includes(v) : v !== state.fVer) return false; }
  if (!state.fGov && state.fType !== 'Government' && typeOf(c) === 'Government') return false;
  if (!state.fRepost && c.rp && c.rp.state === 'repost' && !c.backIn && state.fFilter !== 'Set aside') return false;
  // 4.35 : a person's own account (just a name, no company or contact) is hidden too.
  if (!state.fPerson && state.fType !== 'Person' && typeOf(c) === 'Person' && c.status !== 'stolen') return false;
  if (state.fFol !== 'Any' && PP_SOCIAL.folBand(folOf(c)) !== state.fFol) return false;
  if (state.fType !== 'Any' && typeOf(c) !== state.fType) return false;
  if (state.fCountry !== 'Any' && countryOfAcct(c) !== state.fCountry) return false;
  return true;
}
// 4.36.x ("Socials shows 9 matches but I see none"): copies hidden by the Show government,
// Show reposts and shares and Show personal accounts ticks. The Social media tab number and the
// Quick filter numbers leave them out, so a number never counts copies you can't see.
const ruleHidden = c => !!c && isSoc(c) && ((!state.fGov && state.fType !== 'Government' && typeOf(c) === 'Government') || (!state.fRepost && !!c.rp && c.rp.state === 'repost' && !c.backIn && state.fFilter !== 'Set aside') || (!state.fPerson && state.fType !== 'Person' && typeOf(c) === 'Person' && c.status !== 'stolen'));
// passAcct, leaving one filter out (for the numbers in its own menu).
function passAcctBut(c, k) { const was = state[k]; state[k] = 'Any'; try { return passAcct(c); } finally { state[k] = was; } }
function acctFilterLine(dd, xsAll) {
  // 4.32: xsAll includes hidden reposts (for their count); the other filters count only what shows.
  const xs = state.fRepost ? xsAll : xsAll.filter(c => !(c.rp && c.rp.state === 'repost'));
  const n = (k, test) => xs.filter(c => passAcctBut(c, k) && test(c)).length;
  // 2026-12 (Ben: "Person 0" next to "Show personal accounts (20 hidden)"): each type counts the
  // copies you would see after picking it, so Person and Government count their hidden ones too.
  const nType = t => xs.filter(c => { const was = state.fType; state.fType = t; try { return passAcct(c); } finally { state.fType = was; } }).length;
  const countries = [...new Set(xs.map(countryOfAcct).filter(x => x !== 'nk'))].sort();
  // Only accounts the reader will really read (a copy still waiting for an answer); answered and
  // removed ones are read when you open a copy, so they don't count as "still being read".
  const busy = FCD && FCD.accts ? [...FCD.accts.values()].filter(e => e.copies.some(x => x.status === 'new') && !(FCD.acctInfo || {})[e.key]).length : 0;
  return `<div class="acctfilters" aria-label="Account filters">
    ${dd('fVer', 'Verified', [['Any', 'Any'], ['real', 'Really verified (not bought)', n('fVer', c => REAL_V.includes(verOf(c))) + ' copies'], ['paid', 'Paid check (X blue, Meta Verified)', n('fVer', c => verOf(c) === 'paid') + ''], ['gold', 'Organisation (X gold check)', n('fVer', c => verOf(c) === 'gold') + ''], ['grey', 'Government (grey check)', n('fVer', c => verOf(c) === 'grey') + ''], ['meta', 'Instagram/Facebook check', n('fVer', c => verOf(c) === 'meta') + ''], ['yes', 'Verified by the site', n('fVer', c => verOf(c) === 'yes') + ''], ['no', 'No check', n('fVer', c => verOf(c) === 'no') + ''], ['nk', 'Not known', n('fVer', c => verOf(c) === 'nk') + '']], state.fVer, false, 'Any')}
    ${dd('fFol', 'Followers', [['Any', 'Any'], ...PP_SOCIAL.FOL_BANDS.map(([, , l], i) => [String(i), l, n('fFol', c => PP_SOCIAL.folBand(folOf(c)) === String(i)) + '']), ['nk', 'Not known', n('fFol', c => folOf(c) == null) + '']], state.fFol, false, 'Any')}
    ${dd('fType', 'Account type', [['Any', 'Any'], ...TYPES.map(t => [t, t, nType(t) + '']), ['nk', 'Not known', n('fType', c => typeOf(c) === 'nk') + '']], state.fType, false, 'Any')}
    ${dd('fCountry', 'Country', [['Any', 'Any'], ...countries.map(t => [t, t, n('fCountry', c => countryOfAcct(c) === t) + '']), ['nk', 'Not known', n('fCountry', c => countryOfAcct(c) === 'nk') + '']], state.fCountry, false, 'Any')}
    ${(() => { const g = xs.filter(c => typeOf(c) === 'Government').length; return state.fType === 'Government' ? '' : `<label class="chip" style="cursor:pointer;gap:6px" title="People and offices in government, and anyone running for office. Hidden unless you tick this."><input type="checkbox" data-act="fgov" ${state.fGov ? 'checked' : ''}> Show government${g ? ` <span class="faint">(${g} ${state.fGov ? 'shown' : 'hidden'})</span>` : ''}</label>`; })()}
    ${(() => { const r = xsAll.filter(c => c.rp && c.rp.state === 'repost').length; return `<label class="chip" style="cursor:pointer;gap:6px" title="Posts that only share, repost or quote someone else's post. The original poster is the lead. Hidden unless you tick this."><input type="checkbox" data-act="frepost" ${state.fRepost ? 'checked' : ''}> Show reposts and shares${r ? ` <span class="faint">(${r} ${state.fRepost ? 'shown' : 'hidden'})</span>` : ''}</label>`; })()}
    ${(() => { const g = xs.filter(c => typeOf(c) === 'Person' && c.status !== 'stolen').length; return state.fType === 'Person' ? '' : `<label class="chip" style="cursor:pointer;gap:6px" title="Someone's own account: just a person's name, with no company, website or contact details (a Facebook profile with friends, a LinkedIn /in/ profile). Hidden unless you tick this."><input type="checkbox" data-act="fperson" ${state.fPerson ? 'checked' : ''}> Show personal accounts${g ? ` <span class="faint">(${g} ${state.fPerson ? 'shown' : 'hidden'})</span>` : ''}</label>`; })()}
    ${busy ? `<span class="faint" style="font-size:13px">${plural(busy, 'account')} still being read</span>` : ''}</div>`;
}
// The little badges on a row: check mark, followers, type, company.
function acctBadges(c) {
  const k = kindOfC(c);
  const i0 = infoOf(c);
  if ((!i0 || !i0.ok) && !k) return '';
  const i = { ...(i0 && i0.ok ? i0 : { signs: [] }), type: k ? k.type : '', typeSure: k ? k.sure : '', gov: k && k.type === 'Government' ? k.why : (i0 || {}).gov };
  const vk = verOf(c), v = vBadge(vk);
  const t = i.type && !(i.type === 'Organisation' && vk === 'gold') && !(i.type === 'Government' && vk === 'grey') ? `<span class="atype${i.type === 'Business' || i.type === 'Organisation' ? ' biz' : i.type === 'Government' ? ' gov' : ''}${i.typeSure === 'guess' ? ' guess' : ''}" title="${esc(i.type === 'Government' && i.gov ? 'Government, going by ' + i.gov + '. Hidden unless Show government is on.' : i.type === 'Person' ? 'A person\'s own account, going by ' + (k && k.why || 'the profile') + '. Hidden unless Show personal accounts is on.' : i.typeSure === 'you' ? 'Set by hand' : i.typeSure === 'guess' ? 'A guess from: ' + (i.signs || []).join(', ') : 'Read from the profile' + (i.category ? ': ' + i.category : ''))}">${esc(i.type)}${i.typeSure === 'guess' ? ' (guess)' : ''}</span>` : '';
  const f = i.followers != null ? `<span class="afol num" title="${esc(i.followers.toLocaleString() + ' ' + i.fw + ' on ' + shortDate(i.at))}">${PP_SOCIAL.shortNum(i.followers)} ${esc(i.fw)}</span>` : '';
  const co = i.company ? `<span class="tag ok" title="${esc(i.company)}: named on the account${/facebook/.test(c.site || '') ? ' or its Facebook Page transparency' : ''}">Company: ${esc(i.company.length > 42 ? i.company.slice(0, 40) + '…' : i.company)}</span>` : '';
  return v + t + f + co;
}
// "About this account" in the panel's Account tab.
function acctAbout(c) {
  const a = c.acct; if (!a) return '';
  const i = infoOf(c), busy = INFO_BUSY.has(a.key);
  if (!i) { const k = kindOfC(c); return `<section class="dsec" id="acctabout"><div class="dsh">About this account</div><span class="faint" style="font-size:13px">${busy ? 'Reading the profile in your browser…' : 'Not read yet. PageProof reads every account\'s profile by itself, one at a time.'}</span>${k && k.type ? `<div style="font-size:13px;margin-top:6px">Account type: <b>${esc(k.type)}</b>${k.why ? ' <span class="muted">(going by ' + esc(k.why) + ')</span>' : ''}</div>` : ''}<div class="row" style="gap:8px;margin-top:6px">${typeSetter(c)}</div></section>`; }
  const enc = encodeURIComponent;
  const rows = [];
  if (i.name) rows.push(['Name', i.name]);
  if (i.followers != null) rows.push(['Followers', i.followers.toLocaleString() + ' ' + i.fw]);
  const vk = verOf(c);
  rows.push(['Verified', vk === 'no' ? 'No check' : vk === 'nk' ? 'Not known' : V_KIND[vk][1] + '. ' + V_KIND[vk][2], vk]);
  const k = kindOfC(c);
  rows.push(['Account type', k && k.type ? k.type + (k.sure === 'guess' ? ' (a guess)' : k.sure === 'you' ? ' (set by hand)' : '') + (i.category ? ' · ' + i.category : '') : 'Not known']);
  if (k && k.type === 'Government' && k.why) rows.push(['Why government', 'Going by ' + k.why]);
  if (k && k.type === 'Person' && k.why) rows.push(['Why personal', 'Going by ' + k.why]);
  if (i.signs && i.signs.length) rows.push(['Business signs', i.signs.join(', ')]);
  if (i.company) rows.push(['Company', i.company + (i.address ? '\n' + i.address : '')]);
  if (i.country) rows.push(['Based in', i.place && i.place !== i.country ? i.place : i.country]);
  if (i.created) rows.push(['Created', i.created]);
  if (i.oldNames && i.oldNames.length) rows.push(['Old names', i.oldNames.join(', ')]);
  if (i.igAboutAt) rows.push(['About this account', 'Read from Instagram ' + fmtDate(i.igAboutAt)]);
  if (i.xAboutAt) rows.push(['About this account', 'Country read from X ' + fmtDate(i.xAboutAt)]);
  if (i.website) rows.push(['Website', i.website + (i.shop ? ' (sells things)' : '')]);
  if (i.email) rows.push(['Email', i.email]);
  if (i.phone) rows.push(['Phone', i.phone]);
  const st = (/,\s*([A-Z]{2})\s+\d{5}/.exec(i.address || '') || [])[1];
  const look = i.company ? [['State business register', 'https://opencorporates.com/companies' + (st ? '/us_' + st.toLowerCase() : '') + '?q=' + enc(i.company.replace(/,?\s(LLC|L\.L\.C\.|Inc\.?|Corp\.?|Ltd\.?|Co\.)$/i, ''))], ['USPTO trademarks', 'https://tmsearch.uspto.gov/search/search-results?query=' + enc(i.company.replace(/,?\s(LLC|L\.L\.C\.|Inc\.?|Corp\.?|Ltd\.?|Co\.)$/i, ''))], ['Google', 'https://www.google.com/search?q=' + enc('"' + i.company + '"')]] : [];
  return `<section class="dsec" id="acctabout"><div class="row" style="justify-content:space-between;gap:8px"><div class="dsh" style="margin:0">About this account</div><span class="faint" style="font-size:12px">${i.ok ? 'Read ' + esc(shortDate(i.at)) : 'Couldn\'t read the profile'}${i.failAt && i.ok ? ' · last try failed' : ''}</span></div>
    ${i.ok ? `<dl class="facts">${rows.map(([k, v, ic]) => `<dt>${esc(k)}</dt><dd style="white-space:pre-line;overflow-wrap:anywhere">${ic ? vIcon(ic, 16) + ' ' : ''}${esc(v)}</dd>`).join('')}</dl>` : `<span class="faint" style="font-size:13px">${esc(platOf(c).name)} didn't show the profile. PageProof tries again by itself in 3 days.</span>`}
    ${look.length ? `<div class="row" style="gap:6px;flex-wrap:wrap"><span class="muted" style="font-size:13px">Who's behind ${esc(i.company)}:</span>${look.map(([l, u]) => `<a class="chip" href="${safeUrl(u)}" target="_blank" rel="noreferrer">${esc(l)}</a>`).join('')}</div>` : ''}
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn ghost sm" data-act="readinfo" data-v="${esc(c.id)}"${busy ? ' disabled data-why="Already reading this account. Wait a moment."' : ''}>${busy ? 'Reading…' : 'Read again now'}</button>${typeSetter(c)}</div></section>`;
}

// 4.35: the account type can be changed by hand (never needed: PageProof works it out by itself).
// It is kept for the account and its linked accounts, in the settings backup with the rest.
function typeSetter(c) {
  const cur = (FCD && FCD.acctType && FCD.acctType[acctGroup(c.acct.key)]) || '';
  return `<label class="muted" style="font-size:13px;display:inline-flex;gap:6px;align-items:center">Type is wrong? <select data-act="settype" style="border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--ink);font-size:13px;padding:2px 4px" data-v="${esc(c.acct.key)}" aria-label="Set the account type by hand"><option value="">Work it out (${esc(cur ? 'automatic' : typeOf(c) === 'nk' ? 'not known yet' : typeOf(c))})</option>${TYPES.map(t => `<option value="${esc(t)}"${cur === t ? ' selected' : ''}>${esc(t === 'Person' ? 'Person (personal account)' : t)}</option>`).join('')}</select></label>`;
}

// ---------------------------------------------------------------- finding the account
// Steps, in order (the team lead's design, 4.9): A the link, or a short link's real address; B the site's
// public post info (TikTok, YouTube, X, Tumblr...); C the post page's own tags.
// D (your signed-in browser) and E (you type it) are buttons, never automatic.
const FIND_BUSY = new Set();
async function findAcct(c, again) {
  if (FIND_BUSY.has(c.id)) return null;
  FIND_BUSY.add(c.id);
  const tried = [];
  try {
    let url = c.url, acct = null, post = null;
    if (PP_SOCIAL.isShort(url)) { tried.push('short'); const real = await PP_SOCIAL.unshort(url); if (real) { url = real; const a = PP_SOCIAL.fromUrl(real); if (a) acct = { ...a, from: 'short', sure: 'sure' }; } }
    if (!acct) { const a = PP_SOCIAL.fromUrl(url); if (a) acct = { ...a, from: 'link', sure: 'sure' }; }
    if (PP_SOCIAL.hasPublic(url)) {
      tried.push('public');
      const r = await PP_SOCIAL.publicInfo(url);
      if (r && r.acct && !acct) acct = { ...r.acct, from: 'public', sure: 'sure' };
      if (r && r.post) post = r.post;
    }
    if (!acct || !post) {
      tried.push('page');
      const pf = await readTheirPage(c, again).catch(() => null);
      const r = pf && pf.ok && PP_SOCIAL.fromTags(pf.soc, pf.url || url);
      if (r && r.acct && !acct) acct = { ...r.acct, from: 'page', sure: r.acct.sure || 'likely' };
      if (r && r.post) post = { ...(r.post || {}), ...(post || {}) };
    }
    if (acct) acct.at = new Date().toISOString();
    await FC.setAcct(c.id, acct || undefined, post || undefined);
    const cc = await FC.DB.get('copies', c.id);
    if (cc && !acct) { cc.acctTried = tried; await FC.DB.put('copies', cc); }
    FCD_STALE = true;
    return acct;
  } finally { FIND_BUSY.delete(c.id); }
}
// Every social copy still without an account is looked up quietly, two at a time, while
// Copies found is open. A copy tried in the last 3 days waits (unless you press Look again).
let socQueueOn = false;
async function socQueue() {
  if (socQueueOn || !FCD) return;
  socQueueOn = true;
  try {
    if (await cardSweep().catch(() => 0)) socRedrawSoon();     // 4.35: link preview cards out first
    if (await earlySweep().catch(() => 0)) socRedrawSoon();    // 2026-12-04: posts made before the photo was taken
    if (await oldArtSweep().catch(() => 0)) socRedrawSoon();   // 2026-12-21: artwork on pages older than the photo
    if (await weakSocSweep().catch(() => 0)) socRedrawSoon();  // 2026-12-10: weak preview-only social Maybes
    for (;;) {
      if (route() !== 'found' && route() !== 'review') break;
      // Pause stops these page checks too (4.30.2); Resume starts them again.
      if ((await api.storage.local.get('fcPause')).fcPause) break;
      if (!FCD) await loadFC();
      const rested = c => globalThis.PP_PACE && PP_PACE.resting(c.url);     // 4.64: a site resting after a 429 waits
      const todo = FCD.copies.filter(c => isSoc(c) && !c.acct && c.status !== 'removed' && !FIND_BUSY.has(c.id) && !rested(c) && (!c.acctTry || Date.now() - c.acctTry > 3 * 864e5)).slice(0, 2);
      if (!todo.length) {
        // 4.30: then each new social copy's own picture is checked against your client's photo
        // (one at a time), so "Not seen in the post" shows in the list without opening it.
        const chk = FCD.copies.find(c => (c.status === 'new' || c.removedBy === 'postcheck') && needsPostCheck(c) && !POST_BUSY.has(c.id) && !rested(c) && !(c.postTry && Date.now() - c.postTry < 864e5));
        if (!chk) break;
        chk.postTry = Date.now();
        const r = await postCheck(chk).catch(() => 'err');
        // Instagram has to wait (4.64): this post is checked again in 30 minutes, the others go on.
        if (r === null && chk._paced) { chk._paced = false; chk.postTry = Date.now() - 864e5 + 30 * 60000; continue; }
        if (r === null) { chk.postTry = 0; break; }      // held by Pause / Off / hours: again after Resume
        socRedrawSoon();
        await new Promise(r => setTimeout(r, 800));
        continue;
      }
      await Promise.all(todo.map(c => findAcct(c).catch(() => null).then(() => { c.acctTry = Date.now(); })));
      socRedrawSoon();
      await new Promise(r => setTimeout(r, 800));
    }
  } finally { socQueueOn = false; }
}
let socRedrawT = null;
function socRedrawSoon() {
  clearTimeout(socRedrawT);
  socRedrawT = setTimeout(() => {
    if (!['found', 'review'].includes(route()) || document.querySelector('#rowMenu, dialog[open], details.ddw[open]') || document.activeElement && document.activeElement.matches('input,select,textarea')) return socRedrawSoon();
    FCD_STALE = true; renderAuto();
  }, 2500);
}
// Step D: open the post in your own browser (signed in, like a Capture sees it) in a quiet pinned
// PageProof tab, read who posted it, and close the tab again.
async function findInBrowser(c) {
  let tab;
  try {
    tab = await PP_SOCIAL.openQuiet(c.url);
    await new Promise(r => setTimeout(r, 2500));      // social sites draw the post after loading
    const [res] = await api.scripting.executeScript({ target: { tabId: tab.id }, func: readPostInTab });
    const now = await api.tabs.get(tab.id).catch(() => tab);
    const t = res && res.result;
    const r = t && PP_SOCIAL.fromTags(t, (now && now.url) || c.url);
    const acct = r && r.acct ? { ...r.acct, from: 'browser', sure: r.acct.sure || 'likely', at: new Date().toISOString() } : null;
    await FC.setAcct(c.id, acct || undefined, r && r.post || undefined);
    FCD_STALE = true;
    return acct;
  } catch (e) { return null; } finally { PP_SOCIAL.closeQuiet(tab); }
}
// Runs inside the post's tab: the page's tags and the profile links near the post.
function readPostInTab() {
  const meta = n => { const m = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`); return m ? (m.getAttribute('content') || '').trim() : ''; };
  const link = r => { const l = document.querySelector(`link[rel="${r}"]`); return l ? l.href : ''; };
  const near = [...document.querySelectorAll('article header a[href], article a[href], main header a[href], [role="main"] a[href]')].slice(0, 60).map(a => a.href);
  const html = document.documentElement.innerHTML.slice(0, 2e6);
  const um = /"owner":\{[^{}]{0,200}?"username":"([A-Za-z0-9._]{1,30})"/.exec(html);
  return { ogUrl: meta('og:url'), canonical: link('canonical'), authorUrl: link('author'), title: meta('og:title') || document.title, desc: meta('og:description') || meta('description'), published: meta('article:published_time'), links: near, user: um ? um[1] : '' };
}

// ---------------------------------------------------------------- pieces for the list and panel
// The row's first line on the Social media tab: the account leads.
function socLine(c) {
  const a = c.acct;
  const tags = `${c.status !== 'new' && !oneLine() ? tagFor(c) : ''}${typeof clRowTag === 'function' ? clRowTag(c) : ''}${typeof limTag === 'function' ? limTag(c) : ''}${rpTags(c)}${typeof ppFrameTag === 'function' ? ppFrameTag(c) : ''}
    ${a && c.repeat && c.status === 'new' ? `<span class="tag bad" title="You marked this account stolen before">Marked stolen ${c.repeat === 1 ? 'once' : c.repeat + ' times'} before</span>` : ''}
    ${a ? acctBadges(c) : ''}
    ${!a ? `<button class="btn sm ghost setacct" data-act="openacct" data-v="${esc(c.id)}">Set account</button>` : a.sure === 'likely' ? '<span class="tag warn" title="Read from the page\'s text. Check it once.">Account: likely</span>' : ''}${sigIcons(c)}${typeof rmTag === 'function' ? rmTag(c) : ''}`.trim();
  return `<div class="l1 soc${tags ? '' : ' notag'}"><span class="l1n">${platBadge(c)}${a ? acctHtml(a) : '<b class="nofind">Account not found yet</b>'}<span class="pkind">${esc(postWord(c))}</span></span><span class="l1t">${tags}</span></div>`;
}
// Websites tab: a website showing an embedded social post names the account.
const embedTag = c => c.pf && Array.isArray(c.pf.embeds) && c.pf.embeds.length ? `<span class="tag grey" title="${esc(c.pf.embeds.map(e => e.handle).join(', '))}">Embedded post by ${esc(c.pf.embeds[0].handle)}${c.pf.embeds.length > 1 ? ' +' + (c.pf.embeds.length - 1) : ''}</span>` : '';
// 4.94 : when the post went up, and where PageProof read it. Facebook and LinkedIn hide it.
const pdUp = t => t ? t[0].toUpperCase() + t.slice(1) : '';
function postDateBox(c) {
  if (typeof PP_POSTDATE === 'undefined') return '';
  const r = PP_POSTDATE.ofCopy(c), fb = PP_POSTDATE.isFacebook(c.url);
  const busy = typeof PDATE_BUSY !== 'undefined' && PDATE_BUSY.has(c.id);
  const site = platOf(c).name;
  if (r && r.disagree && !r.picked) {
    return `<div class="pdbox warn" id="pdbox"><span class="tag warn">Dates disagree</span><span style="font-size:13px">These dates are more than a day apart, so none is used until you pick one:</span>
      ${r.sources.map(s => `<div class="row" style="gap:8px;font-size:13px"><b>${esc(PP_POSTDATE.short(s.ms, s.day))}</b><span class="faint" style="flex:1;min-width:0">${esc(pdUp(s.how))}</span><button class="btn sm" data-act="pdpick" data-v="${esc(s.from)}">Use this one</button></div>`).join('')}</div>`;
  }
  if (r && r.ms) {
    return `<div class="pdbox" id="pdbox"><span><b class="pddate">Posted ${esc(PP_POSTDATE.long(r.ms, r.day))}</b>${PP_POSTDATE.hides(c.url) ? ' <span class="tag blue" title="' + esc(site) + ' does not show this date on the post">Hidden date</span>' : ''}${r.ways > 1 ? ` <span class="tag ok" title="${esc(r.sources.map(s => pdUp(s.how)).join('\n'))}">Checked ${r.ways} ways</span>` : ''}</span>
      <span class="faint" style="font-size:13px">${PP_POSTDATE.hides(c.url) ? esc(site) + ' hides this date. ' : ''}${esc(pdUp(PP_POSTDATE.said(r)))}${r.picked ? ', picked by you <a href="#" data-act="pdpick" data-v="">Change</a>' : ''}.</span></div>`;
  }
  if (fb) {
    const none = c.pdate && c.pdate.none;
    return `<div class="pdbox" id="pdbox"><span class="muted" style="font-size:13px">${busy ? 'Finding the hidden date in a quiet tab…' : none ? 'Facebook hid this post\'s date and PageProof could not find it. Check that you are signed in to Facebook in this browser, then try again.' : 'Facebook hides this post\'s date. PageProof can read it from the post in a quiet tab (you need to be signed in to Facebook).'}</span>
      ${busy ? '' : `<span><button class="btn sm" data-act="pdfind">${none ? 'Try again' : 'Find the hidden date'}</button></span>`}</div>`;
  }
  return '';
}
// "The post": shown instead of the live page for social copies (they nearly all block it).
function postCard(c) {
  const fromPage = c.pf && c.pf.ok && c.pf.soc ? (PP_SOCIAL.fromTags(c.pf.soc, c.pf.url || c.url) || {}).post : null;
  const p = { ...(fromPage || {}), ...(c.post || {}) };
  const busy = PF_BUSY.has(c.id) || FIND_BUSY.has(c.id);
  const pd = postDateBox(c);
  const bits = [p.date && !pd ? 'Posted ' + shortDate(p.date) : '', p.likes != null ? p.likes.toLocaleString() + ' likes' : '', p.comments != null ? p.comments.toLocaleString() + ' comments' : ''].filter(Boolean);
  return `<section class="dsec postcard" id="postcard"><div class="row" style="justify-content:space-between;gap:8px"><div class="dsh" style="margin:0">The post</div><span class="faint" style="font-size:12px">No live preview: ${esc(platOf(c).name)} blocks it</span></div>
    ${p.caption ? `<p class="cap">“${esc(p.caption)}”</p>` : `<p class="faint" style="margin:0;font-size:13px">${busy ? 'Reading the post…' : 'The caption isn\'t public. Open the post to see it.'}</p>`}
    ${pd}${bits.length ? `<span class="muted" style="font-size:13px">${esc(bits.join(' · '))}</span>` : ''}
    <div class="row" style="gap:6px"><a class="btn sm" href="${safeUrl(linkOf(c))}" target="_blank" rel="noreferrer">${ic('ext', 14)} Open post</a><button class="btn sm" data-act="capturecopy">${ic('capture', 14)} Capture the post</button><button class="btn ghost sm" data-act="trypage">Try the live preview anyway</button></div></section>${rpBox(c)}`;
}
// The panel's Account tab.
function acctPane(c) {
  const a = c.acct, e = a && FCD.accts.get(a.key);
  const g = a ? acctGroup(a.key) : '';
  const stolen = a ? (FCD.stolenBy.get(g) || []).filter(x => x.id !== c.id) : [];
  const linked = a ? (FCD.acctLinks.find(x => x.includes(a.key)) || []).filter(k => k !== a.key) : [];
  const same = a ? (FCD.byName.get(PP_SOCIAL.plainName(a)) || []).filter(x => x.key !== a.key && !linked.includes(x.key)) : [];
  const samePhoto = FCD.copies.filter(x => x.id !== c.id && isSoc(x) && x.photo === c.photo && x.status !== 'removed' && FC.baseOf(x.site) !== FC.baseOf(c.site));
  const name = a ? PP_SOCIAL.bareName(a) : '';
  const tried = (c.acctTried || []).map(t => ({ short: 'Followed the short link', public: 'Asked ' + platOf(c).name + '\'s public post info', page: 'Read the post page' }[t])).filter(Boolean);
  const edit = state.acctEdit === c.id || !a;
  return `${a ? `<div class="acctcard"><span class="oav" style="background:${platOf(c).color}">${esc((name[0] || '?').toUpperCase())}</span><div style="min-width:0;flex:1">
      <b style="font-size:16px;overflow-wrap:anywhere">${esc(a.handle)}</b>${a.name && a.name !== name ? ` <span class="muted">${esc(a.name)}</span>` : ''}
      <div class="muted" style="font-size:13px">${esc(platOf(c).name)} ${a.kind && a.kind !== 'account' ? a.kind : 'account'} · <a href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">Open account ${ic('ext', 12)}</a></div>
      <div class="faint" style="font-size:12px">Found from: ${esc(FROM[a.from] || 'the link')} ${sureTag(a)}</div></div>
      <button class="btn ghost sm" data-act="editacct" data-v="${esc(c.id)}">Change</button></div>`
    : `<div class="banner warn" style="padding:10px 12px;flex-direction:column;align-items:stretch;gap:6px"><b>The account isn't in this link</b><span style="font-size:13px">${tried.length ? 'PageProof tried: ' + esc(tried.join(', ')) + '. ' : ''}${platOf(c).name === 'Instagram' || platOf(c).name === 'Facebook' ? esc(platOf(c).name) + ' often hides posts from anything not signed in. ' : ''}Looking in your own browser nearly always works.</span></div>`}
    ${edit ? `<div class="acctset"><label for="acctIn" style="font-weight:600;font-size:14px">${a ? 'Set a different account' : 'Set the account'}</label>
      <div class="row" style="gap:6px"><input id="acctIn" class="chip" style="min-height:34px;padding:0 10px;font-size:14px;flex:1 1 200px" placeholder="Paste the profile link, or @name" value="${a && a.from === 'you' ? esc(a.url) : ''}"><button class="btn sm primary" data-act="saveacct" data-v="${esc(c.id)}">Save</button></div>
      <div class="row" style="gap:6px"><button class="btn sm" data-act="browseracct" data-v="${esc(c.id)}">${ic('eye', 14)} Look in your browser</button><button class="btn ghost sm" data-act="findacct" data-v="${esc(c.id)}">Look again</button>${a ? `<button class="btn ghost sm" data-act="clearacct" data-v="${esc(c.id)}">Clear</button>` : ''}</div>
      <span class="faint" style="font-size:12px">"Look in your browser" opens the post in a background tab (signed in, like a Capture), reads who posted it, and closes the tab.</span></div>` : ''}
    ${a ? `<section class="dsec"><div class="dsh">This account</div><dl class="facts">
      <dt>Stolen before</dt><dd>${stolen.length ? `<b style="color:var(--bad)">${plural(stolen.length, 'time')}</b>${c.repeatAt && c.repeatAt.length ? '<br><span class="muted" style="font-size:13px">' + esc(c.repeatAt.slice(-4).map(shortDate).join(', ')) + '</span>' : ''}` : '<span class="muted">Never</span>'}</dd>
      <dt>Copies found</dt><dd>${e ? plural(e.copies.length, 'copy', 'copies') : '1 copy'}${e && e.clients.size ? '<br><span class="muted" style="font-size:13px">' + esc([...e.clients].slice(0, 4).join(', ')) + '</span>' : ''} <button class="btn ghost sm" data-act="acctonly" data-v="${esc(a.key)}">See them</button></dd>
    </dl></section>${acctAbout(c)}` : ''}
    ${samePhoto.length ? `<section class="dsec"><div class="dsh">Same photo on other platforms</div>${samePhoto.slice(0, 8).map(x => `<button class="lookup" style="text-align:left;cursor:pointer" data-act="openrow" data-v="${esc(x.id)}">${platBadge(x, 22)}<span><b>${esc(x.acct ? x.acct.handle : 'Account not found')}</b><br><span class="muted" style="font-size:13px">${esc(postWord(x))} · ${esc(STATUS[x.status][0])}</span></span></button>`).join('')}</section>` : ''}
    ${a ? `<section class="dsec"><div class="dsh">The same account on other platforms</div>
      ${linked.length ? linked.map(k => { const x = FCD.accts.get(k); return `<div class="row" style="gap:8px;font-size:14px">${x ? platBadge({ site: x.site }, 20) : ''}<b>${esc(x ? x.acct.handle : k)}</b><span class="tag ok">same person</span><button class="btn ghost sm" style="margin-left:auto" data-act="unlinkacct" data-v="${esc(a.key + '\n' + k)}">Not the same</button></div>`; }).join('') : ''}
      ${same.map(x => `<div class="row" style="gap:8px;font-size:14px">${platBadge({ site: x.site }, 20)}<b>${esc(x.acct.handle)}</b><span class="muted">${plural(x.copies.length, 'copy', 'copies')}${x.stolen.length ? ', ' + x.stolen.length + ' stolen' : ''}</span><button class="btn sm" style="margin-left:auto" data-act="linkacct" data-v="${esc(a.key + '\n' + x.key)}">Same person</button></div>`).join('')}
      ${!linked.length && !same.length ? '<span class="faint" style="font-size:13px">No account with this name found on another platform yet.</span>' : ''}
      ${name && name.length > 2 && !name.includes('/') ? `<div class="row" style="gap:6px;flex-wrap:wrap"><span class="muted" style="font-size:13px">Look for ${esc('@' + name)} on</span>${PP_SOCIAL.ELSEWHERE.filter(([d]) => d !== a.plat).map(([, n, f]) => `<a class="chip" href="${safeUrl(f(name))}" target="_blank" rel="noreferrer">${esc(n)}</a>`).join('')}</div>
      <span class="faint" style="font-size:12px">"Same person" joins two accounts: stolen before, Hide and the Accounts list then count them together. A matching name alone doesn't prove it's the same person.</span>` : ''}</section>` : ''}
    ${a ? `<details class="hidebox" id="okbox"><summary><b>Is this account allowed to use the photo?</b> <span class="muted" style="font-size:13px">Approve it</span></summary>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
      ${c.clientName ? `<button class="lookup" style="text-align:left;cursor:pointer" data-act="approveacct" data-v="client"><span style="color:var(--ok);display:inline-flex">${ic('check', 20)}</span><span><b>Approve ${esc(a.handle)} for ${esc(c.clientName)}</b><br><span class="muted" style="font-size:13px">Their posts of ${esc(c.clientName)}'s photos stop showing as new.</span></span></button>` : ''}
      <button class="lookup" style="text-align:left;cursor:pointer" data-act="approveacct" data-v="all"><span style="color:var(--ok);display:inline-flex">${ic('check', 20)}</span><span><b>Approve ${esc(a.handle)} for every client</b><br><span class="muted" style="font-size:13px">For a client's own account or a licensed partner. All their posts are marked Licensed.</span></span></button></div></details>` : ''}
    <details class="hidebox" id="hidebox"${a ? '' : ' open'}><summary><b>Don't want results from this account?</b> <span class="muted" style="font-size:13px">Hide it</span></summary>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">${hideChoices(c).map(([v, l, d, warn]) => `<button class="lookup${warn ? ' warnhide' : ''}" style="text-align:left;cursor:pointer" data-act="hidesite" data-v="${esc(v)}"><span style="color:var(--bad);display:inline-flex">${ic('ban', 20)}</span><span><b>${esc(l)}</b><br><span class="${warn ? '' : 'muted'}" style="font-size:13px;${warn ? 'color:var(--bad)' : ''}">${esc(d)}</span></span></button>`).join('')}
      <span class="faint" style="font-size:13px">Hidden accounts and sites never show again. Bring them back from Settings › Site lists.</span></div></details>`;
}
// Hide choices on social copies: only the account. A whole social site can never be hidden (4.9.4).
function socHideChoices(c) {
  const p = platOf(c);
  return c.acct ? [[c.acct.key, 'Hide ' + c.acct.handle, 'Only this account. Other ' + p.name + ' accounts still show.']] : [];
}

// ---------------------------------------------------------------- the Accounts list (Social tab)
function accountsView(rows) {
  const m = new Map();
  for (const c of rows) {
    const k = c.acct ? acctGroup(c.acct.key) : '~';
    if (!m.has(k)) m.set(k, { k, xs: [], keys: new Set() });
    const e = m.get(k); e.xs.push(c); if (c.acct) e.keys.add(c.acct.key);
  }
  const fol = e => { const c = e.xs.find(x => x.acct && infoOf(x) && infoOf(x).followers != null); return c ? infoOf(c).followers : -1; };
  const by = { stolen: (a, b) => (FCD.stolenBy.get(b.k) || []).length - (FCD.stolenBy.get(a.k) || []).length, fol: (a, b) => fol(b) - fol(a), copies: (a, b) => b.xs.length - a.xs.length, new: (a, b) => b.xs.filter(x => x.status === 'new').length - a.xs.filter(x => x.status === 'new').length };
  const list = [...m.values()].sort((a, b) => (a.k === '~') - (b.k === '~') || (by[state.aSort] || by.stolen)(a, b) || b.xs.length - a.xs.length);
  const missing = rows.filter(c => !c.acct && c.status !== 'removed');
  const allowed = k => { try { return RS_LISTS.allowed.includes(k); } catch (e) { return false; } };
  const tr = e => {
    if (e.k === '~') return `<tr class="arow" data-act="acctonly" data-v="~"><td><span class="plat" style="--pc:#6B7280">?</span> <b style="color:var(--warn)">Account not found yet</b></td><td></td><td></td><td></td><td></td><td class="num">${e.xs.length}</td><td class="num">${e.xs.filter(x => x.status === 'new').length}</td><td class="num">${e.xs.filter(x => x.status === 'stolen').length}</td><td>${esc([...new Set(e.xs.map(x => x.clientName).filter(Boolean))].slice(0, 2).join(', '))}</td><td><span class="tag warn">Set account</span></td><td></td></tr>`;
    const first = e.xs.find(x => x.acct.key === e.k) || e.xs[0], a = first.acct;
    const st = (FCD.stolenBy.get(e.k) || []).length, others = [...e.keys].filter(k => k !== a.key);
    const linked = (FCD.acctLinks.find(g => g.includes(a.key)) || []).filter(k => k !== a.key && !e.keys.has(k));
    const clients = [...new Set(e.xs.map(x => x.clientName).filter(Boolean))];
    const i = infoOf(first), vk = verOf(first), vt = V_KIND[vk] ? `<span title="${esc(V_KIND[vk][1] + ': ' + V_KIND[vk][2])}">${vIcon(vk, 17)}</span>` : vk === 'no' ? '<span class="faint">No</span>' : '<span class="faint">?</span>';
    const status = allowed(a.key) ? '<span class="tag ok">Approved</span>' : st ? '<span class="tag bad">Known stolen</span>' : '<span class="tag grey">Watching</span>';
    return `<tr class="arow" data-act="acctonly" data-v="${esc(a.key)}"><td>${platBadge(first)} ${acctHtml(a)}${others.length || linked.length ? ` <span class="faint" style="font-size:12px">+ ${esc([...others, ...linked].map(k => (FCD.accts.get(k) || { acct: { handle: k } }).acct.handle + ' on ' + PP_SOCIAL.platform((FCD.accts.get(k) || {}).site || k.split('/')[0]).name).join(', '))}</span>` : ''}</td>
      <td class="num">${i && i.ok && i.followers != null ? PP_SOCIAL.shortNum(i.followers) : '<span class="faint">?</span>'}</td><td>${vt}</td><td>${i && i.ok && i.type ? esc(i.type) + (i.typeSure === 'guess' ? ' <span class="faint">(guess)</span>' : '') : '<span class="faint">Not known</span>'}${i && i.company ? '<br><span class="faint" style="font-size:12px">' + esc(i.company) + '</span>' : ''}</td><td>${i && i.country ? esc(i.country) + (i.xAboutAt ? '<br><span class="faint" style="font-size:12px">From X\'s "About this account"</span>' : '') : '<span class="faint">?</span>'}</td>
      <td class="num">${e.xs.length}</td><td class="num">${e.xs.filter(x => x.status === 'new').length}</td><td class="num">${st}</td><td>${esc(clients.slice(0, 2).join(', '))}${clients.length > 2 ? ' +' + (clients.length - 2) : ''}</td><td>${status}</td>
      <td><a class="btn ghost sm" href="${safeUrl(a.url)}" target="_blank" rel="noreferrer" data-act="openlink" aria-label="Open ${esc(a.handle)}">${ic('ext', 14)}</a></td></tr>`;
  };
  return `${missing.length ? `<div class="banner info" style="margin:12px 14px 0;padding:10px 12px"><span style="flex:1 1 260px;font-size:14px"><b>${plural(missing.length, 'post', 'posts')} without an account yet.</b> PageProof keeps trying by itself. Looking in your browser finds most of the rest (it opens each post in a background tab for a few seconds).</span><button class="btn sm" data-act="browserall">Look up ${missing.length} in your browser</button></div>` : ''}
  <div style="overflow-x:auto"><table class="accts"><thead><tr><th>Account</th>${[['fol', 'Followers'], ['', 'Verified'], ['', 'Type'], ['', 'Country'], ['copies', 'Copies'], ['new', 'New'], ['stolen', 'Stolen']].map(([k, l]) => k ? `<th><button class="thsort${state.aSort === k ? ' on' : ''}" data-act="asort" data-v="${k}" aria-pressed="${state.aSort === k}">${l}${state.aSort === k ? ' ▾' : ''}</button></th>` : `<th>${l}</th>`).join('')}<th>Clients</th><th>Status</th><th></th></tr></thead><tbody>${list.map(tr).join('')}</tbody></table></div>`;
}

// ---------------------------------------------------------------- new social sites, asked once
function socAskBanner(copies) {
  const seen = new Set();
  for (const c of copies) {
    if (c.status === 'removed') continue;
    const b = FC.baseOf(c.site);
    if (seen.has(b)) continue; seen.add(b);
    const why = PP_SOCIAL.askFor(c);
    if (why) return `<div class="banner info socask" role="status"><span class="plat" style="--pc:#6B7280">?</span><div style="flex:1 1 260px;min-width:0"><b>New social site found: ${esc(b)}</b><div style="font-size:13px">${esc(why)}. Social sites go on the Social media tab, and Stolen and Hide work per account there.</div></div><button class="btn sm primary" data-act="socmark" data-v="${esc(b)}|social">Yes, social</button><button class="btn sm" data-act="socmark" data-v="${esc(b)}|web">No, a website</button></div>`;
  }
  return '';
}

Object.assign(ACTS, {
  fperson: async (v, el) => { state.fPerson = !!(el && el.checked); await api.storage.local.set({ ppShowPerson: state.fPerson }).catch(() => {}); render(true); },
  settype: async (v, el) => {
    const t = el ? el.value : '';
    const all = (await FC.meta.get('acctType')) || {};
    const g = acctGroup(v);
    if (t) all[g] = t; else delete all[g];
    await FC.meta.set('acctType', all);
    if (FCD) FCD.acctType = all;
    toast(t ? 'Set to ' + t + '.' + (t === 'Person' && !state.fPerson ? ' Its copies are hidden with the other personal accounts.' : t === 'Government' && !state.fGov ? ' Its copies are hidden with the other government accounts.' : '') : 'PageProof works the type out by itself again.');
    render(true);
  },
  fgov: async (v, el) => { state.fGov = !!(el && el.checked); await api.storage.local.set({ ppShowGov: state.fGov }).catch(() => {}); render(true); },
  ftab: v => { switchTab(v); render(true); },
  readinfo: async v => {
    const c = FCD.copies.find(x => x.id === v);
    if (!c || !c.acct) return;
    const p = readAcctInfo(c.acct); render(true);
    const i = await p;
    if (i) await siteNote(acctSite(c.acct), !!i.ok);
    toast(i && i.ok ? 'Read ' + c.acct.handle + '\'s profile.' : platOf(c).name + ' didn\'t show the profile. PageProof tries again in 3 days.');
    render(true);
  },
  asort: v => { state.aSort = v; render(true); },
  unhidok: async () => { await (globalThis.browser || chrome).storage.local.remove('ppSocialUnhid'); if (FCD) FCD.unhid = []; render(true); },
  fplat: v => { state.fPlat = state.fPlat === v ? 'Any' : v; state.more = 250; render(true); },
  sview: v => { state.sView = v; render(true); },
  acctonly: v => { state.fAcct = v; state.sView = 'copies'; state.fFilter = 'All'; state.more = 250; render(true); },
  openacct: async v => { closeRowMenu(); state.open = v; state.dTabFor = v; state.dTab = 'acct'; await render(true); ppPopTo('cpPane-acct'); },
  editacct: v => { state.acctEdit = state.acctEdit === v ? '' : v; render(true); },
  trypage: async () => { state.dView = 'page'; state.forcePage = state.open; await render(true); },
  saveacct: async v => {
    const c = FCD.copies.find(x => x.id === v), i = document.getElementById('acctIn');
    if (!c || !i) return;
    const a = PP_SOCIAL.fromTyped(i.value, c.site);
    if (!a) return toast('Paste a profile link (like instagram.com/name) or type @name.');
    const undo = await FC.setAcct(v, { ...a, from: 'you', sure: 'sure', at: new Date().toISOString() });
    HIST.push({ label: 'account set to ' + a.handle, undo, open: v });
    state.acctEdit = ''; FCD_STALE = true; toastUndo('Account set to ' + a.handle + '. Kept for this post from now on.'); render(true);
  },
  clearacct: async v => { const undo = await FC.setAcct(v, null); HIST.push({ label: 'account cleared', undo, open: v }); state.acctEdit = ''; FCD_STALE = true; toastUndo('Account cleared.'); render(true); },
  findacct: async v => {
    const c = FCD.copies.find(x => x.id === v); if (!c) return;
    toast('Looking for the account…');
    const a = await findAcct(c, true); FCD_STALE = true;
    toast(a ? 'Found: ' + a.handle : 'Still not found. Try "Look in your browser".'); render(true);
  },
  browseracct: async v => {
    const c = FCD.copies.find(x => x.id === v); if (!c) return;
    toast('Opening the post in a background tab for a few seconds…');
    const a = await findInBrowser(c); FCD_STALE = true;
    toast(a ? 'Found: ' + a.handle + (a.sure === 'likely' ? ' (likely: check it once)' : '') : 'Your browser couldn\'t see who posted it either. Paste the profile link instead.'); render(true);
  },
  browserall: async () => {
    const xs = FCD.copies.filter(c => isSoc(c) && !c.acct && c.status !== 'removed' && visible(c));
    let n = 0, i = 0;
    for (const c of xs) { i++; toast(`Looking in your browser: ${i} of ${xs.length}…`); if (await findInBrowser(c)) n++; if (route() !== 'found') break; }
    FCD_STALE = true; toast(`Found ${n} of ${xs.length} accounts.`); render(true);
  },
  linkacct: async v => {
    const [a, b] = v.split('\n');
    const links = (await FC.meta.get('acctLinks')) || [];
    const ga = links.find(g => g.includes(a)), gb = links.find(g => g.includes(b));
    const next = links.filter(g => g !== ga && g !== gb);
    next.push([...new Set([...(ga || [a]), ...(gb || [b])])]);
    await FC.meta.set('acctLinks', next); FC.backupSoon();
    HIST.push({ label: 'accounts joined', undo: async () => { await FC.meta.set('acctLinks', links); FC.backupSoon(); } });
    FCD_STALE = true; toastUndo('Joined: they now count as the same person.'); render(true);
  },
  unlinkacct: async v => {
    const [a, b] = v.split('\n');
    const links = (await FC.meta.get('acctLinks')) || [];
    const next = links.map(g => g.includes(a) && g.includes(b) ? g.filter(k => k !== b) : g).filter(g => g.length > 1);
    await FC.meta.set('acctLinks', next); FC.backupSoon();
    HIST.push({ label: 'accounts split', undo: async () => { await FC.meta.set('acctLinks', links); FC.backupSoon(); } });
    FCD_STALE = true; toastUndo('Split: they count as separate accounts again.'); render(true);
  },
  approveacct: async v => {
    const c = FCD.copies.find(x => x.id === (state.actOn || state.open));
    if (!c || !c.acct) return;
    const who = v === 'client' ? c.clientName : '', key = c.acct.key;
    const i = LIST.indexOf(c.id);
    const nextId = LIST.slice(i + 1).find(id => { const x = FCD.copies.find(y => y.id === id); return x && !(x.acct && x.acct.key === key); }) || '';
    // 2026-12-16: every New post from this account leaves the list at the click (approveNow in fc-found.js).
    const ids = approveNow(x => x.acct && x.acct.key === key && (!who || x.clientName === who), c.id);
    if (!state.actOn) state.open = nextId;
    toastUndo(c.acct.handle + ' is approved' + (who ? ' for ' + who : ' for every client') + '. Their posts are marked Licensed.');
    render(true);
    let undo;
    try { undo = await FC.approveAccount(c.acct, who, c.id); }
    catch (e) { console.error(e); approveDone(ids, true); return render(true); }
    approveDone(ids);
    HIST.push({ label: c.acct.handle + ' approved' + (who ? ' for ' + who : ' for every client'), undo, open: c.id });
    render(true);
  },
  socmark: async v => {
    const [site, kind] = v.split('|');
    const was = await PP_SOCIAL.setMine(site, kind); FC.backupSoon();
    HIST.push({ label: site + ' marked ' + (kind === 'social' ? 'social' : 'a website'), undo: () => PP_SOCIAL.setMine(site, was) });
    FCD_STALE = true; toastUndo(kind === 'social' ? site + ' is a social site now. Its copies are on the Social media tab.' : site + ' stays a website.'); render(true);
  },
});

// The platform chips above the Social media list: one per platform, with how many it would show.
function passMainNoPlat(c) { const was = state.fPlat; state.fPlat = 'Any'; try { return passMain(c); } finally { state.fPlat = was; } }
function platChips(xs) {
  const n = new Map();
  for (const c of xs) { const p = platOf(c); const e = n.get(p.key) || { p, n: 0, site: c.site }; e.n++; n.set(p.key, e); }
  const list = [...n.values()].sort((a, b) => b.n - a.n);
  if (!list.length) return '';
  return `<div class="platchips" role="group" aria-label="Platforms"><button class="pchip${state.fPlat === 'Any' ? ' on' : ''}" data-act="fplat" data-v="Any" aria-pressed="${state.fPlat === 'Any'}">All platforms <i class="num">${xs.length}</i></button>
    ${list.map(e => `<button class="pchip${state.fPlat === e.p.key ? ' on' : ''}" data-act="fplat" data-v="${esc(e.p.key)}" aria-pressed="${state.fPlat === e.p.key}">${platBadge({ site: e.site }, 18)}${esc(e.p.name)} <i class="num">${e.n}</i></button>`).join('')}</div>`;
}
function passMainNoAcct(c) { const k = ['fVer', 'fFol', 'fType', 'fCountry', 'fRepost'], was = k.map(x => state[x]), g = [state.fGov, state.fPerson]; k.forEach(x => { state[x] = x === 'fRepost' ? true : 'Any'; }); state.fGov = true; state.fPerson = true; try { return passMain(c); } finally { k.forEach((x, i) => { state[x] = was[i]; }); [state.fGov, state.fPerson] = g; } }

// ---------------------------------------------------------------- reposts and shares (4.32)
// A copy found on an account page is checked in your browser: PageProof finds the exact post, and
// tells you when it is only a share or repost of someone else's post (repost.js). Reposts are hidden
// unless "Show reposts and shares" is ticked, and point to the original post. Never answered for you.
state.fRepost = false;
api.storage.local.get('ppShowReposts').then(st => { if (st && st.ppShowReposts) state.fRepost = true; }).catch(() => {});
const isRepost = c => !!(c.rp && c.rp.state === 'repost');
const exactPost = c => (c.rp && c.rp.post) || '';
const linkOf = c => exactPost(c) || c.url;
const RP_BUSY = new Set();
const rpWord = c => ({ share: 'Share', repost: 'Repost', quote: 'Quote', reblog: 'Reblog' }[(c.rp && c.rp.kind) || ''] || PP_REPOST.WORD[PP_REPOST.plat(c.site)] || 'Repost');
const origName = c => c.rp && c.rp.orig ? acctText(c.rp.orig) : 'another account';
async function rpCheck(c) {
  const t0 = Date.now(), r = await rpCheckNow(c);
  if (r && typeof PP_STATS !== 'undefined') { PP_STATS.add('job.repost.n'); PP_STATS.add('job.repost.' + (r.state === 'blocked' || r.state === 'failed' ? 'fail' : 'ok')); PP_STATS.time('job.repost', Date.now() - t0); }
  return r;
}
async function rpCheckNow(c) {
  if (RP_BUSY.has(c.id)) return null;
  RP_BUSY.add(c.id);
  try {
    PP_SOCIAL.halt.on = false;
    const rp = await PP_REPOST.check(c).catch(() => ({ at: new Date().toISOString(), state: 'failed' }));
    // Paused or switched off half way: nothing is saved, so it is checked again after Resume.
    if (!rp || PP_SOCIAL.halt.on) return null;
    // Read the copy again right before saving and change only rp, so an answer given meanwhile stays.
    const cc = await FC.DB.get('copies', c.id);
    if (!cc) return null;
    cc.rp = rp; await FC.DB.put('copies', cc);
    c.rp = rp; FCD_STALE = true;
    return rp;
  } finally { RP_BUSY.delete(c.id); }
}
// New social copies that need it are checked quietly, one at a time, while Copies found is open.
// Same rules as the account reader (4.30.2): only while Keep searching is on, not paused and inside
// its hours, "Read account details" on, the per-site limits (X 1 per 2 minutes / 30 a day, others
// 1 a minute / 150 a day, 2 empty pages = the site rests 6 hours), one page a minute.
let rpQueueOn = false;
const rpSite = c => c.acct ? acctSite(c.acct) : (isXAcct({ plat: PP_SOCIAL.listed(c.site) }) ? 'x' : PP_SOCIAL.listed(c.site) || c.site);
async function rpQueue() {
  if (rpQueueOn || !FCD) return;
  rpQueueOn = true;
  try {
    for (;;) {
      if (route() !== 'found' && route() !== 'review') break;
      if ((await api.storage.local.get('ppAcctRead').catch(() => ({}))).ppAcctRead === false) break;
      if (!(await FC.quietOK()).ok) break;        // Resume / hours starting again restarts it (below)
      // One background tab at a time: wait while the account reader has one open.
      if (INFO_BUSY.size) { await new Promise(r => setTimeout(r, 5000)); continue; }
      if (!FCD) await loadFC();
      const L = await siteLimits();
      const c = FCD.copies.filter(c => isSoc(c) && PP_REPOST.due(c) && !RP_BUSY.has(c.id) && !siteWait(L, rpSite(c)))
        .sort((a, b) => (PP_REPOST.profileOnly(b) ? 1 : 0) - (PP_REPOST.profileOnly(a) ? 1 : 0) || String(b.firstSeen || '').localeCompare(String(a.firstSeen || '')))[0];
      if (!c) break;
      const rp = await rpCheck(c);
      if (rp) await siteNote(rpSite(c), rp.state !== 'blocked' && rp.state !== 'failed');
      socRedrawSoon();
      await new Promise(r => setTimeout(r, INFO_GAP()));
    }
  } finally { rpQueueOn = false; }
}
api.storage.onChanged.addListener(ch => {
  if (!ch.fcPause && !ch.fcKeep && !ch.ppAcctRead) return;
  FC.quietOK().then(ok => { if (ok.ok && FCD) rpQueue(); }).catch(() => {});
});
// Tags on the row.
function rpTags(c) {
  if (isRepost(c)) return `<span class="tag warn" title="${esc(rpWord(c))} of ${esc(origName(c))}'s post. The original post is the lead.${c.rp.sure === 'likely' ? ' Read from the page: check it once.' : ''}">${esc(rpWord(c))} of ${esc(c.rp.orig ? c.rp.orig.handle : 'another account')}</span>`;
  if (exactPost(c)) return '<span class="tag blue" title="The link went to the account page. PageProof found the post that holds the photo.">Exact post found</span>';
  if (PP_REPOST.profileOnly(c)) return `<span class="tag grey" title="The search engine linked the account page, not one post.">${RP_BUSY.has(c.id) ? 'Finding the post…' : 'Link goes to the account page'}</span>`;
  return '';
}
// The box in the copy's panel ("The post" section).
function rpBox(c) {
  const p = PP_REPOST.plat(c.site);
  if (!p) return '';
  const busy = RP_BUSY.has(c.id), rp = c.rp, prof = PP_REPOST.profileOnly(c);
  const again = `<button class="btn ghost sm" data-act="rpcheck" data-v="${esc(c.id)}"${busy ? ' disabled' : ''}>${busy ? 'Looking…' : 'Look again'}</button>`;
  if (busy && !rp) return `<section class="dsec rpbox"><div class="dsh">${prof ? 'Finding the post' : 'Checking for a share or repost'}</div><p class="muted" style="margin:0;font-size:13px">${prof ? 'Scrolling the account page in a background tab to find the post that holds the photo…' : 'Opening the post in a background tab…'}</p></section>`;
  if (rp && rp.state === 'repost') {
    return `<section class="dsec rpbox"><div class="dsh">${esc(rpWord(c))} of someone else's post</div>
      <p style="margin:0;font-size:14px">${esc(c.acct ? acctText(c.acct) : 'This account')} ${rp.kind === 'quote' ? 'quoted' : rp.kind === 'share' ? 'shared' : rp.kind === 'reblog' ? 'reblogged' : 'reposted'} a post by <b>${esc(origName(c))}</b>. The original poster is the lead.${rp.sure === 'likely' ? ' <span class="tag warn">likely</span>' : ''}</p>
      <div class="row" style="gap:6px;flex-wrap:wrap">${rp.origPost ? `<a class="btn sm" href="${safeUrl(rp.origPost)}" target="_blank" rel="noreferrer">${ic('ext', 14)} Open the original post</a>` : ''}${rp.orig && rp.orig.url ? `<a class="btn sm" href="${safeUrl(rp.orig.url)}" target="_blank" rel="noreferrer">${ic('ext', 14)} Open ${esc(rp.orig.handle)}</a>` : ''}${rp.post ? `<a class="btn ghost sm" href="${safeUrl(rp.post)}" target="_blank" rel="noreferrer">${ic('ext', 14)} Open their ${esc(rpWord(c).toLowerCase())}</a>` : ''}${again}</div>
      <span class="faint" style="font-size:13px">Reposts and shares are hidden from the list unless "Show reposts and shares" is ticked. Nothing was answered for you.</span></section>`;
  }
  if (!prof) return rp && rp.state === 'own' ? '' : '';
  if (rp && rp.post) return `<section class="dsec rpbox"><div class="dsh">Exact post found</div><p class="muted" style="margin:0;font-size:13px">The search linked the account page. This is the post that holds the photo${rp.pct ? ` (${rp.pct}% lines up)` : ''}.</p><div class="row" style="gap:6px"><a class="btn sm" href="${safeUrl(rp.post)}" target="_blank" rel="noreferrer">${ic('ext', 14)} Open the post</a>${again}</div></section>`;
  const why = !rp ? 'PageProof will look for the post shortly.' : rp.state === 'own' ? 'The photo is on the account page, but the post\'s own link wasn\'t shown.' : rp.state === 'blocked' ? platOf(c).name + ' asked to log in. Log in to ' + platOf(c).name + ' in this browser, then press Look again.' : 'The photo wasn\'t found in the newest posts. It may be older, or deleted.';
  return `<section class="dsec rpbox"><div class="dsh">Link goes to the account page, not the post</div><p class="muted" style="margin:0;font-size:13px">${esc(why)}</p><div class="row" style="gap:6px"><button class="btn sm" data-act="rpcheck" data-v="${esc(c.id)}"${busy ? ' disabled' : ''}>${busy ? 'Looking…' : rp ? 'Look again' : 'Find the post now'}</button></div></section>`;
}
Object.assign(ACTS, {
  frepost: async (v, el) => { state.fRepost = !!(el && el.checked); await api.storage.local.set({ ppShowReposts: state.fRepost }).catch(() => {}); render(true); },
  rpcheck: async v => {
    await loadFC();
    const c = FCD.copies.find(x => x.id === v); if (!c) return;
    toast(PP_REPOST.profileOnly(c) ? 'Looking for the post on ' + (c.acct ? c.acct.handle : 'the account') + '\'s page in a background tab…' : 'Opening the post in a background tab…');
    const p = rpCheck(c); render(true);
    const rp = await p;
    toast(!rp ? 'This site isn\'t checked for reposts.' : rp.state === 'repost' ? rpWord(c) + ' of ' + origName(c) + '.' : rp.post ? 'Found the post.' : rp.state === 'own' ? 'Their own post, not a repost.' : rp.state === 'blocked' ? platOf(c).name + ' asked to log in.' : 'The photo wasn\'t found on the page.');
    render(true);
  },
});
