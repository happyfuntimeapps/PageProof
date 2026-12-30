// Self-checks (2026-12-10, Ben: "We need checks and balances for every feature to catch as much
// as it can"). X changed its profile page and every X account quietly became "Not known" for
// weeks. These checks make that kind of quiet breakage show up the same day:
//  1. Every reader (account details, post pictures, post dates, their page) counts, per site, how
//     often a page opened but came back blank. Far worse than its own usual = a red alarm.
//  2. "Not known" labels (account type, country) are counted when they are read. A jump = yellow.
//  4. After every update, the first 3 days are compared with the 3 days before it.
//  6. The same error many times in a day (or a new crash) shows on Home.
//  7. Everything PageProof does by itself notes when it last ran (Settings › Health › Schedules).
// 14. A reader that comes back blank saves the page it read (code taken out) to Documents ›
//     PageProof › problems, so Claude can fix it from the real page.
// Numbers and plain site names only (x, instagram, web...): never a link, an account or a client.
const PP_SELF = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const DAY = 864e5, HOUR = 36e5;
  const pad = n => String(n).padStart(2, '0');
  const keyOf = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const lastDays = (n, back = 0) => Array.from({ length: n }, (_, i) => keyOf(new Date(Date.now() - (back + n - 1 - i) * DAY)));

  // ---------------------------------------------------------------- sites and readers
  const SOC = { 'x.com': 'x', 'twitter.com': 'x', 'instagram.com': 'instagram', 'facebook.com': 'facebook', 'fb.com': 'facebook', 'fb.watch': 'facebook', 'threads.net': 'threads', 'threads.com': 'threads', 'tiktok.com': 'tiktok', 'youtube.com': 'youtube', 'youtu.be': 'youtube', 'linkedin.com': 'linkedin' };
  const SITE_NAME = { x: 'X', instagram: 'Instagram', facebook: 'Facebook', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', social: 'other social sites', web: 'websites' };
  const READ_NAME = { profile: 'Account details', post: 'Post pictures', date: 'Post dates', page: 'Their page', xup: 'The "is this post still up" check' };
  const READ_WHAT = { profile: 'profile pages opened but showed no name or followers', post: 'posts opened but no picture could be read', date: 'posts opened but no post date could be found', page: 'pages opened but no picture could be found', xup: 'site was asked about posts but gave no clear answer' };
  const LABEL_NAME = { type: 'account type', country: 'country' };
  function hostOf(u) { try { return new URL(u).hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.|web\.)/, ''); } catch (e) { return String(u || '').toLowerCase(); } }
  // The short site name a count is kept under: x, instagram ... social (another social site), web.
  function siteKey(u) {
    const h = hostOf(u);
    for (const [d, k] of Object.entries(SOC)) if (h === d || h.endsWith('.' + d)) return k;
    try { if (globalThis.PP_SOCIAL && PP_SOCIAL.isSocial(h)) return 'social'; } catch (e) { /* not loaded */ }
    return 'web';
  }
  const stat = (k, n) => { if (typeof PP_STATS !== 'undefined') PP_STATS.add(k, n); };
  // A reader finished with a page that DID open (a page that never loaded is not counted).
  function reader(kind, url, blank, html) {
    if (!READ_NAME[kind]) return;
    const s = siteKey(url);
    stat('rd.' + kind + '.' + s + '.n');
    if (blank) { stat('rd.' + kind + '.' + s + '.blank'); if (html) saveProblem(kind + '-' + s, html, { every: 6 * HOUR, data: true }).catch(() => {}); }
  }
  // A label read from a page that opened: known or "Not known".
  function label(kind, url, unknown) {
    if (!LABEL_NAME[kind]) return;
    const s = siteKey(url);
    stat('lbl.' + kind + '.' + s + '.n');
    if (unknown) stat('lbl.' + kind + '.' + s + '.unk');
  }

  // ---------------------------------------------------------------- problem pages (pick 14)
  // Would a blank page from this reader be saved now? (Documents folder set up, not saved in the
  // last 6 hours.) Callers ask first, so the page's code is only read out of the tab when needed.
  async function wantPage(kind, url) {
    try {
      if (typeof RS_DOCS === 'undefined' || (await RS_DOCS.state()) !== 'granted') return false;
      const at = ((await api.storage.local.get('ppProblemAt')).ppProblemAt || {})[kind + '-' + siteKey(url)] || 0;
      return Date.now() - at > 6 * HOUR;
    } catch (e) { return false; }
  }
  // The page in a tab, as it is drawn now (only when wantPage says it would be kept).
  async function pageOf(tabId, kind, url) {
    if (!tabId || !api.scripting || !(await wantPage(kind, url))) return '';
    try { const [r] = await api.scripting.executeScript({ target: { tabId }, func: () => document.documentElement.outerHTML.slice(0, 4e6) }); return (r && r.result) || ''; } catch (e) { return ''; }
  }
  // 2026-12-03 safety check: a problem page is kept only so its layout can be looked at, so its
  // code is taken out before it is saved (an antivirus may wrongly flag packed-up code in a file in
  // Documents, and opening the file by double-click would run it). Scripts, frames and plug-ins are
  // removed, on...= code is renamed (pp-inert.js), and a rule at the top tells the browser never to
  // run code in the file. With data: true, the page's own DATA blocks (JSON, which is never run)
  // stay, because post dates and profile numbers are read from them.
  function defuse(html, o = {}) {
    try {
      const s = String(html || '');
      const note = /^<!--[^\n]*-->\n/.exec(s);
      const doc = new DOMParser().parseFromString(typeof ppInertHtml === 'function' ? ppInertHtml(s) : s, 'text/html');
      doc.querySelectorAll('script').forEach(el => {
        const t = String(el.getAttribute('type') || '').toLowerCase();
        if (o.data && /^application\/(ld\+)?json$/.test(t)) { el.removeAttribute('src'); return; }
        el.remove();
      });
      doc.querySelectorAll('noscript, iframe, frame, frameset, object, embed, applet, base, meta[http-equiv], link[rel~=preload], link[rel~=modulepreload], link[rel~=prefetch]').forEach(el => el.remove());
      doc.querySelectorAll('*').forEach(el => { for (const a of [...el.attributes]) if (/^(data-pp-)?on/i.test(a.name)) el.removeAttribute(a.name); });
      doc.querySelectorAll('[href], [src], [action], [formaction]').forEach(el => {
        for (const a of ['href', 'src', 'action', 'formaction']) if (/^\s*(javascript|vbscript|data:text\/html)/i.test(el.getAttribute(a) || '')) el.setAttribute(a, '#');
      });
      const csp = doc.createElement('meta');
      csp.setAttribute('http-equiv', 'Content-Security-Policy');
      csp.setAttribute('content', "script-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'");
      (doc.head || doc.documentElement).prepend(csp);
      return '<!DOCTYPE html>\n' + (note ? note[0] : '') + '<!-- Code removed by PageProof: this copy is for looking at only. -->\n' + doc.documentElement.outerHTML;
    } catch (e) { return ''; }
  }
  // Saves a page to Documents › PageProof › problems as <name>-page-<date>-<time>.html, at most
  // once per name every `every` ms. The newest 30 problem pages are kept. Returns the file name.
  async function saveProblem(name, html, o = {}) {
    if (!html || !name) return '';
    try {
      const st = (await api.storage.local.get('ppProblemAt')).ppProblemAt || {};
      if (Date.now() - (st[name] || 0) < (o.every || 3 * HOUR)) return '';
      if (typeof RS_DOCS === 'undefined' || (await RS_DOCS.state()) !== 'granted') return '';
      const d = await RS_DOCS.dir(); if (!d) return '';
      const dir = await d.getDirectoryHandle('problems', { create: true });
      const n = new Date();
      const file = String(name).replace(/[^a-z0-9-]/gi, '').slice(0, 40) + '-page-' + keyOf(n) + '-' + pad(n.getHours()) + pad(n.getMinutes()) + '.html';
      const safe = defuse(html, o); if (!safe) return '';
      const w = await (await dir.getFileHandle(file, { create: true })).createWritable();
      await w.write(safe); await w.close();
      st[name] = Date.now(); await api.storage.local.set({ ppProblemAt: st });
      const names = []; for await (const [k, h] of dir.entries()) if (h.kind === 'file' && /-page-\d{4}-\d\d-\d\d-\d{4}\.html$/.test(k)) names.push(k);
      names.sort((a, b) => a.slice(-20).localeCompare(b.slice(-20)));
      for (const old of names.slice(0, Math.max(0, names.length - 30))) await dir.removeEntry(old).catch(() => {});
      stat('problem.saved');
      return file;
    } catch (e) { return ''; }
  }

  // ---------------------------------------------------------------- versions (pick 4)
  // Every version this browser ran, with when it started: [{ v, at }], the last 12.
  async function noteVersion() {
    try {
      const v = api.runtime.getManifest().version;
      const log = (await api.storage.local.get('ppVerLog')).ppVerLog || [];
      if (log.length && log[log.length - 1].v === v) return log;
      log.push({ v, at: Date.now() });
      await api.storage.local.set({ ppVerLog: log.slice(-12) });
      return log;
    } catch (e) { return []; }
  }
  if (typeof location !== 'undefined' && /\.html$/.test(location.pathname || '')) setTimeout(() => noteVersion(), 3000);

  // ---------------------------------------------------------------- schedules (pick 7)
  // When something PageProof does by itself last ran. Most of them already keep their own time;
  // ran() is for the ones that don't.
  async function ran(id) {
    try { const r = (await api.storage.local.get('ppRan')).ppRan || {}; r[id] = Date.now(); await api.storage.local.set({ ppRan: r }); } catch (e) { /* only a help */ }
  }
  // Monday to Friday days between then and today (0 = today).
  function workDaysSince(t) {
    const d = new Date(t); d.setHours(0, 0, 0, 0);
    const end = new Date(); end.setHours(0, 0, 0, 0);
    let n = 0;
    while (d < end && n < 400) { d.setDate(d.getDate() + 1); if (d.getDay() > 0 && d.getDay() < 6) n++; }
    return n;
  }
  const when = t => {
    const d = new Date(t), today = keyOf() === keyOf(d);
    return (today ? 'today ' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ', ') + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  };
  // Each: { id, title, every (words), at, lvl: ok | warn | bad | grey, text }
  async function schedules() {
    const st = await api.storage.local.get(['ppSelfTest', 'ppSocialTest', 'ppBk', 'ppBkTest', 'fcKeep', 'fcStatus', 'fcPause', 'ppRan', 'ppStats', 'ppAds']);
    let ch = {}; try { ch = (typeof FC !== 'undefined' && FC.meta ? await FC.meta.get('chores') : null) || {}; } catch (e) { /* fine */ }
    let bkSet = false; try { bkSet = typeof PP_SYNC !== 'undefined' && PP_SYNC.supported && !!(await PP_SYNC.handle('bk')); } catch (e) { /* fine */ }
    const k = st.fcKeep || {}, keepOn = !!k.on && !st.fcPause;
    const s = st.fcStatus || {}, alive = s.beat && Date.now() - s.beat < 3 * 60000 && !['hours', 'off', 'paused', 'offline', 'nonet', 'allow', 'setup'].includes(s.state);
    const now = Date.now(), weekly = (st.ppStats || {}).weekly || null, R = st.ppRan || {};
    const out = [];
    // hourly while Keep searching runs; daily = work days; weekly = 7 days
    const add = (id, title, every, at, kind, needKeep, extra = '') => {
      let lvl = 'ok', text = every + ' · last ' + (at ? when(at) : 'never');
      if (needKeep && !k.on) { out.push({ id, title, every, at, lvl: 'grey', text: every + ' · waits for Keep searching (switched off)' }); return; }
      if (!at) { out.push({ id, title, every, at, lvl: 'grey', text: every + ' · not run yet' + extra }); return; }
      if (kind === 'hour') { const h = (now - at) / HOUR; if (alive && h > 8) lvl = 'bad'; else if (alive && h > 3) lvl = 'warn'; }
      else if (kind === 'day') { const n = workDaysSince(at); if (n >= 4) lvl = 'bad'; else if (n >= 2) lvl = 'warn'; if (n >= 2) text += '. Late: ' + n + ' work days'; }
      else if (kind === 'week') { const dd = (now - at) / DAY; if (dd > 16) lvl = 'bad'; else if (dd > 9) lvl = 'warn'; if (dd > 9) text += '. Late: ' + Math.round(dd) + ' days since it ran'; }
      if (kind === 'hour' && lvl !== 'ok') text += '. Late: ' + Math.round((now - at) / HOUR) + ' hours while Keep searching was running';
      if (lvl !== 'ok' && needKeep && !keepOn) lvl = 'grey';
      out.push({ id, title, every, at, lvl, text: text + extra });
    };
    add('drive', 'Read Google Drive for new photos', 'Every hour', ch.quick || 0, 'hour', true);
    add('full', 'Weekly read of every folder', 'Once a week, work days', ch.full || 0, 'week', true);
    const sf = st.ppSelfTest || {};
    if (!sf.off) add('selftest', 'Daily check: search sites', 'Every work day, before the first photo', sf.at || 0, 'day', true);
    const so = st.ppSocialTest || {};
    if (!so.off) add('social', 'Daily check: social sites', 'Every work day, while PageProof is open', so.at || 0, 'day', true);
    if (bkSet) {
      add('backup', 'Backup to Google Drive', 'Every work day', (st.ppBk || {}).at || 0, 'day', false);
      const t = st.ppBkTest || null;
      add('restore', 'Backup restore test', 'Once a week', t ? t.at : 0, 'week', false, t && t.ok === false ? '. Last test: ' + t.why : '');
    }
    if (!(st.ppStats || {}).weeklyOff) add('stats', 'Weekly stats file', 'Fridays 5:30 PM', weekly ? weekly.at : 0, 'week', false);
    // Only while a video client is set to repeat (pp-video.js).
    try { if (R.video && (((await FC.meta.get('vidCfg')) || {}).clients || []).some(x => x.every && x.every !== 'off')) add('video', 'Credit search for video clients, by itself', 'As often as you chose for each client', R.video, 'week', true); } catch (e) { /* fine */ }
    if (R.watch) add('watch', 'Watching', 'A little every hour', R.watch, 'hour', true);
    // 2026-12-23: Google's list of ad sellers. Three failed downloads in a row = red, whatever the date.
    const ad = st.ppAds || {};
    if (ad.date || ad.tried) {
      add('adlist', 'Google\'s list of ad sellers', 'Once a week', ad.date ? Date.parse(ad.date) : 0, 'week', true, ad.err ? '. Last try failed: ' + ad.err : '');
      const o = out[out.length - 1];
      if (o.lvl !== 'bad' && ad.err) o.lvl = (ad.fails || 0) >= 3 ? 'bad' : 'warn';
    }
    // A failed restore test is red whatever its date.
    for (const o of out) if (o.id === 'restore' && st.ppBkTest && st.ppBkTest.ok === false) o.lvl = 'bad';
    return out;
  }

  // ---------------------------------------------------------------- alerts
  const c = (D, k) => (D && D.c && D.c[k]) || 0;
  const sum = list => (typeof PP_STATS !== 'undefined' ? PP_STATS.sum(list) : { c: {} });
  const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
  // { kind.site: [n, bad] } from keys like rd.profile.x.n / rd.profile.x.blank
  function pairs(D, pre, badWord) {
    const out = {};
    for (const [k, v] of Object.entries((D && D.c) || {})) {
      if (!k.startsWith(pre + '.')) continue;
      const m = new RegExp('^' + pre.replace('.', '\\.') + '\\.(\\w+)\\.(\\w+)\\.(n|' + badWord + ')$').exec(k);
      if (!m) continue;
      const o = out[m[1] + '.' + m[2]] || (out[m[1] + '.' + m[2]] = [0, 0]);
      o[m[3] === 'n' ? 0 : 1] += v;
    }
    return out;
  }
  function readerAlerts(days) {
    const out = [];
    const W = pairs(sum(lastDays(3).map(k => days[k])), 'rd', 'blank'), U = pairs(sum(lastDays(27, 3).map(k => days[k])), 'rd', 'blank');
    for (const [key, [n, b]] of Object.entries(W)) {
      const [kind, site] = key.split('.'), u = U[key];
      const usual = u && u[0] >= 10 ? u[1] / u[0] : null;
      if (n < (usual == null ? 4 : 6) || !b) continue;
      const rate = b / n;
      if (rate < (usual == null ? 0.75 : Math.max(0.6, usual + 0.35))) continue;
      const sn = SITE_NAME[site] || site;
      out.push(['bad', READ_NAME[kind] + ' came back blank on ' + sn + ' (' + b + ' of ' + n + ' in the last 3 days)',
        'The ' + READ_WHAT[kind] + '. ' + (usual == null ? '' : 'Usually ' + Math.round(usual * 100) + ' in 100 come back blank. ') + (site === 'web' ? 'Many websites may be blocking PageProof, or something broke in PageProof. ' : sn + ' may have changed its page, or this browser is signed out of it. ')
        + 'A copy of a blank page goes to Documents › PageProof › problems. Save stats for Claude and send the file.']);
    }
    return out;
  }
  function labelAlerts(days) {
    const out = [];
    const W = pairs(sum(lastDays(2).map(k => days[k])), 'lbl', 'unk'), U = pairs(sum(lastDays(28, 2).map(k => days[k])), 'lbl', 'unk');
    for (const [key, [n, b]] of Object.entries(W)) {
      const [kind, site] = key.split('.'), u = U[key];
      if (n < 10 || !u || u[0] < 20) continue;
      const now = b / n, was = u[1] / u[0];
      if (now < was + 0.3 || now < 0.5) continue;
      out.push(['warn', '"Not known" ' + LABEL_NAME[kind] + ' jumped to ' + Math.round(now * 100) + '% on ' + (SITE_NAME[site] || site),
        b + ' of the last ' + n + ' accounts read (last 2 days). Usually ' + Math.round(was * 100) + '%. The page still opens, but where the ' + LABEL_NAME[kind] + ' sits may have moved. Save stats for Claude and send the file.']);
    }
    return out;
  }
  function updateAlerts(days, log) {
    if (!Array.isArray(log) || log.length < 2) return [];
    const cur = log[log.length - 1];
    if (!cur || Date.now() - cur.at > 3 * DAY) return [];
    const start = keyOf(new Date(cur.at));
    const after = sum(Object.keys(days).filter(k => k >= start).map(k => days[k]));
    const startD = new Date(start + 'T12:00');
    const before = sum([1, 2, 3].map(i => days[keyOf(new Date(startD - i * DAY))]));
    const out = [], on = new Date(cur.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const tail = 'Compared with the 3 days before you updated on ' + on + '. This often means the new version broke something: save stats for Claude and send the file.';
    for (const [e, name] of [['google', 'Google Lens'], ['yandex', 'Yandex'], ['bing', 'Bing']]) {
      const an = c(after, 'eng.' + e + '.n'), bn = c(before, 'eng.' + e + '.n');
      if (an < 10 || bn < 10) continue;
      const a = c(after, 'eng.' + e + '.links') / an, b = c(before, 'eng.' + e + '.links') / bn;
      if (b >= 2 && a <= b * 0.5) out.push(['warn', 'Since ' + cur.v + ', ' + name + ' finds ' + Math.round((1 - a / b) * 100) + '% fewer links', 'About ' + Math.round(a) + ' links a photo now, ' + Math.round(b) + ' before. ' + tail]);
    }
    if (c(before, 'photos') >= 50 && c(after, 'photos') >= 30) {
      const b = c(before, 'copies.new') / c(before, 'photos'), a = c(after, 'copies.new') / c(after, 'photos');
      if (b >= 0.02 && a <= b * 0.5) out.push(['warn', 'Since ' + cur.v + ', far fewer new copies are found', 'About ' + Math.round(a * 100) + ' new copies from every 100 photos now, ' + Math.round(b * 100) + ' before. ' + tail]);
    }
    const A = pairs(after, 'rd', 'blank'), B = pairs(before, 'rd', 'blank');
    for (const [key, [n, bl]] of Object.entries(A)) {
      const o = B[key]; if (!o || n < 6 || o[0] < 6) continue;
      if (bl / n >= o[1] / o[0] + 0.35) { const [kind, site] = key.split('.'); out.push(['warn', 'Since ' + cur.v + ', ' + READ_NAME[kind].toLowerCase() + ' on ' + (SITE_NAME[site] || site) + ' come back blank more often', bl + ' of ' + n + ' now, ' + o[1] + ' of ' + o[0] + ' before. ' + tail]); }
    }
    for (const [j, name] of [['page', 'Reading their page'], ['post', 'Checking social posts'], ['acct', 'Reading account details']]) {
      const an = c(after, 'job.' + j + '.n'), bn = c(before, 'job.' + j + '.n');
      if (an < 10 || bn < 10) continue;
      const a = c(after, 'job.' + j + '.fail') / an, b = c(before, 'job.' + j + '.fail') / bn;
      if (a >= b + 0.3) out.push(['warn', 'Since ' + cur.v + ', ' + name.toLowerCase() + ' fails more often', pct(c(after, 'job.' + j + '.fail'), an) + '% failed now, ' + pct(c(before, 'job.' + j + '.fail'), bn) + '% before. ' + tail]);
    }
    return out;
  }
  // The error diary (pp-guard.js) for today: the same error many times, or a crash that is new.
  const PLACE_WORDS = [[/fc-found|fc-social|fc-extra|fc-previews/, 'Copies found'], [/runner/, 'Keep searching'], [/revsearch|rsearch/, 'searching'], [/viewer/, 'the capture page'], [/pp-home|app\.js/, 'Home'], [/fc-health|pp-settings/, 'Settings'], [/pp-backup/, 'backups']];
  function errorAlerts(diaryDays, log) {
    if (!diaryDays) return [];
    const today = diaryDays[keyOf()] || {}, out = [];
    const before = new Set(); for (const [k, d] of Object.entries(diaryDays)) if (k !== keyOf()) for (const p of Object.keys(d || {})) before.add(p);
    const cur = Array.isArray(log) && log.length ? log[log.length - 1] : null;
    for (const [place, v] of Object.entries(today).sort((a, b) => b[1].n - a[1].n)) {
      if (!v || v.kind !== 'error' || /^Saving to the browser|^Other places/.test(place)) continue;
      const crash = /^(Page crash|Unfinished task)/.test(place), isNew = !before.has(place);
      if (!(v.n >= 10 || (crash && isNew && v.n >= 3))) continue;
      const where = (PLACE_WORDS.find(([re]) => re.test(place)) || [0, ''])[1];
      const first = new Date(v.first || Date.now()), afterUpd = cur && v.first - cur.at < 6 * HOUR && v.first >= cur.at;
      out.push([v.n >= 10 && crash ? 'bad' : 'warn', 'PageProof hit the same error ' + v.n + ' times today' + (where ? ' in ' + where : ''),
        'First at ' + first.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + (afterUpd ? ', right after the update to ' + cur.v : '') + (isNew ? ' (new this week)' : '') + '. Nothing may look wrong on screen, but something may not have saved. Save stats for Claude and send the file so Claude can see exactly where.']);
      if (out.length >= 2) break;
    }
    return out;
  }
  function schedAlerts(sched) {
    return (sched || []).filter(s => s.lvl === 'bad').map(s => ['bad', s.title + ' has not run as it should', s.text + '. See Settings › Health › Schedules.']);
  }
  // Every self-check alert: [level, what, more]. m holds verLog, diaryDays and sched (see pp-report.js model).
  function alerts(st, m = {}) {
    const days = (st && st.days) || {};
    const out = [];
    for (const f of [() => readerAlerts(days), () => labelAlerts(days), () => updateAlerts(days, m.verLog), () => errorAlerts(m.diaryDays, m.verLog), () => schedAlerts(m.sched)]) {
      try { out.push(...f()); } catch (e) { /* a check must never break the page */ }
    }
    return out;
  }
  // Numbers for the stats file: each reader's and label's counts in a range.
  function statLines(D) {
    const L = [];
    const R = pairs(D, 'rd', 'blank'), B = pairs(D, 'lbl', 'unk');
    const r = Object.entries(R).map(([k, [n, b]]) => k + ' ' + n + ' read, ' + b + ' blank');
    const l = Object.entries(B).map(([k, [n, b]]) => k + ' ' + n + ' read, ' + b + ' not known');
    if (r.length) L.push('  Readers (opened pages): ' + r.join('; '));
    if (l.length) L.push('  Labels: ' + l.join('; '));
    return L;
  }

  return { siteKey, reader, label, wantPage, pageOf, defuse, saveProblem, noteVersion, ran, schedules, workDaysSince, alerts, readerAlerts, labelAlerts, updateAlerts, errorAlerts, statLines, SITE_NAME, READ_NAME };
})();
if (typeof self !== 'undefined') self.PP_SELF = PP_SELF;
