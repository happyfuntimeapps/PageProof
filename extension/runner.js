// Keep searching: searches the photos in the shared Google Drive one at a time, all day, in this
// small pinned PageProof tab. The background opens it when Keep searching is on.
//  - Rests between photos (the pace), only in the hours you picked.
//  - Keeps going (at half speed) while the daily batch runs. Waits while Google Drive can't be reached, while the computer is busy
//    or on low battery, and gives a search site an hour's rest if it asks "are you a robot".
//  - Looks for new photos every hour (this and last quarter's folders), every folder once a week
//    (on a weekday, 8 AM to 6 PM, when the office computers are on).
//  - Reads who is behind new sites.
const api = globalThis.browser || globalThis.chrome;
const $ = id => document.getElementById(id);
// 4.42: jobs = the one-photo searches running now (at most 2: one with Google, and Yandex and Bing
// on another photo while Google is still busy). lastG / lastF = when Google / Yandex and Bing last
// started a photo. bgSkip = the photos a big search is doing (Keep searching leaves them alone).
// 4.50: this pinned tab is in the background, where the browser slows its timers (to once a
// minute after 5 minutes hidden), so the speed ladder's short gaps came late. Its waits come from a
// worker's clock instead (timer-worker.js, the same one a running search uses).
const RCLOCK = (() => {
  let w = null, n = 0;
  const cbs = new Map();
  try { w = new Worker('timer-worker.js'); w.onmessage = e => { const c = cbs.get(e.data.id); if (c) { if (c.once) cbs.delete(e.data.id); c.fn(); } }; } catch (e) { w = null; }
  // The worker could not start: everything waiting on it goes to the page's own timers instead.
  if (w) w.onerror = () => { w = null; for (const [id, c] of cbs) { if (c.once) setTimeout(() => { if (cbs.delete(id)) c.fn(); }, c.ms); else { const t = setInterval(() => { if (cbs.has(id)) c.fn(); else clearInterval(t); }, c.ms); } } };
  return {
    after(ms, fn) { if (!w) return setTimeout(fn, ms); const id = 'w' + (++n); cbs.set(id, { fn, once: true, ms }); w.postMessage({ type: 'after', id, ms }); return id; },
    every(ms, fn) { if (!w) return setInterval(fn, ms); const id = 'w' + (++n); cbs.set(id, { fn, ms }); w.postMessage({ type: 'every', id, ms }); return id; },
    cancel(id) { if (typeof id === 'string') { cbs.delete(id); if (w) w.postMessage({ type: 'cancel', id }); } else { clearTimeout(id); clearInterval(id); } },
  };
})();
const S = { me: null, jobs: [], lastG: 0, lastF: 0, bgSkip: new Set(), skip: new Set(), win: null, cpu: null, busyTicks: 0, ticking: false, allowAsked: 0, driveWait: 0, stepMs: 0, idleMs: 0, bgMs: 0, reading: false };
const NAMES = { google: 'Google', yandex: 'Yandex', bing: 'Bing' };
const MY_VER = api.runtime.getManifest().version;
// Is this tab running old code? After an update (or Reload) this page can keep the old version, or
// lose its link to PageProof altogether. Then it loads itself again, which gives it the new code.
let reloading = false;
async function stale() {
  if (reloading) return true;
  let now = '';
  try {
    if (!api.runtime || !api.runtime.id) throw new Error('cut off');
    now = (await api.storage.local.get('ppRunVer')).ppRunVer || '';
  } catch (e) { reloading = true; location.reload(); return true; }
  if (!now || now === MY_VER) return false;
  reloading = true;
  try { await stopJob('PageProof was updated'); } catch (e) { /* closed */ }
  location.reload();
  return true;
}
const time = t => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const secText = sec => sec >= 120 ? Math.round(sec / 60) + ' minutes' : sec >= 60 && sec % 60 === 0 ? (sec / 60) + (sec === 60 ? ' minute' : ' minutes') : sec + ' seconds';

// The account details reader (main PageProof page, 4.30.2) says how far it is in fcAcctRead.
function acctLine() {
  const a = S.acct;
  if (!a || Date.now() - (a.beat || 0) > 10 * 60000 || !a.total) return '';
  if (a.state === 'reading' || a.state === 'resting') return ' Reading account details ' + Math.min(a.done + 1, a.total) + ' of ' + a.total + '.';
  if (a.state === 'held' && a.why === 'site' && a.sites && a.sites.length) return ' Account details: ' + a.sites.map(x => x === 'x' ? 'X' : x).join(', ') + ' showed empty pages, so ' + (a.sites.length > 1 ? 'they are' : 'it is') + ' left alone until ' + time(a.until) + '.';
  return '';
}
// How PageProof is doing: what stopped Keep searching (counted each time it starts waiting).
const PAUSES = ['paused', 'fifty', 'nonet', 'offline', 'allow', 'busy', 'using', 'resting', 'setup'];
async function status(state, text, extra = {}) {
  if (state !== S.statState) {
    // 2026-12-02: each break goes in the pause list when it ends, with how long it lasted and the
    // photos searched before it ('setup' is not a break; a big search is counted as working;
    // breaks under 2 minutes are only counted, under "Times it stopped").
    if (S.breakAt && PAUSES.includes(S.statState) && !['setup', 'fifty'].includes(S.statState) && Date.now() - S.breakAt >= 120000) PP_STATS.pause('keep', S.statState, { at: S.breakAt, ms: Date.now() - S.breakAt, job: 'keep' });
    S.breakAt = PAUSES.includes(state) ? Date.now() : 0;
    if (PAUSES.includes(state)) PP_STATS.add('keep.pause.' + state);
    S.statState = state;
  }
  S.lastText = text; S.lastExtra = extra; S.stepMs = 0;
  if (state !== 'paused' && state !== 'off') text += acctLine();
  // 4.64: for 10 minutes after an update, say that it carried on by itself.
  if (S.picked && Date.now() - S.picked < 10 * 60000 && state !== 'off') text = (state === 'paused' ? 'PageProof was updated and stays paused, as you left it. ' : 'Picked up after the update. ') + text;
  const st = { state, text, beat: Date.now(), win: S.win, tabId: S.me, jobTab: S.jobs[0] ? S.jobs[0].tab : null, jobs: S.jobs.length, ver: MY_VER, lanes: laneInfo(), ...extra };
  S.lastSt = st;
  await api.storage.local.set({ fcStatus: st });
  const LABEL = { starting: ['Starting', 'ok'], running: ['Searching', 'ok'], waiting: ['Resting', 'ok'], off: ['Off', 'grey'], paused: ['Paused', 'grey'], hours: ['Outside your hours', 'grey'], fifty: ['Big search running', 'ok'],
    nonet: ['Internet is down', 'bad'], offline: ['Google Drive offline', 'bad'], allow: ['Needs one click', 'warn'], busy: ['Computer busy', 'warn'], using: ['Waiting while you work', 'grey'], resting: ['Search sites resting', 'warn'], setup: ['Not set up', 'warn'], idle: ['Nothing due', 'ok'] };
  const [l, c] = LABEL[state] || ['Working', 'grey'];
  $('state').textContent = l; $('state').className = 'tag ' + c;
  $('text').textContent = text;
  $('now').hidden = !extra.current;
  if (extra.current) { $('nowName').textContent = extra.current.name; $('nowSub').textContent = extra.current.sub || ''; $('nowImg').src = extra.current.thumb || 'icons/icon48.png'; }
  $('pause').textContent = state === 'paused' ? 'Resume' : 'Pause';
}

// Is the computer busy? (ui/hardware.js) Keep searching waits until it calms down.
const computerBusy = () => ppBusy(S, true);   // waits only when under 5% of the memory is free

// Daily batch (or another big Drive search) is running: it says so every 20 seconds and says
// "finished" at the end. 5 minutes of silence also counts as finished (its page was closed), so a
// slow moment on a busy computer no longer lets Keep searching start in the middle of it.
const fiftyRunning = f => !!(f && f.beat && f.running !== false && Date.now() - f.beat < 5 * 60000);
const inHours = (k, d) => FC.inHours(k, d);
// Whole library check (big batch #5): a few photos at a time get a look from the small preview
// inside them (64 KB each, never the whole photo), so every search also spots copies of the
// other photos. 20 photos every 20 seconds; 5 a minute while you use the PC; 10 minutes off
// after Drive is slow. Off with the switch on Keep searching › Settings.
S.libNext = 0; S.libBusy = false;
// Photos without a preview inside (improvement pick 10): read in full, a few at a time, only after
// 5 minutes without mouse or keys, inside the hours, and never while a search waits for memory.
S.fullNext = 0; S.fullBusy = false;
async function libFullTick(k) {
  if (k.libCheck === false || k.libFull === false || S.fullBusy || Date.now() < S.fullNext) return;
  const away = async () => { const s = await FC.useState(FC.AWAY_SEC); return !!s && s !== 'active' && !(await api.storage.local.get('fcPause')).fcPause; };
  if (!(await away())) return;
  S.fullBusy = true;
  try {
    const r = await FC.libFullStep(8, away);
    S.fullNext = Date.now() + (r.slow ? 15 * 60000 : r.full || !r.left ? 3600000 : 20000);
    if (r.done) S.sortNew = true;                   // big shoots are sorted again with the new looks
  } catch (e) { S.fullNext = Date.now() + 15 * 60000; console.warn('PageProof whole library check (full read):', e); }
  finally { S.fullBusy = false; }
}
// Photos of one client that only look alike (2026-12-23): the real photo check says if they are the same
// photo, from the small previews on this computer. 6 pairs every 20 seconds, 2 a minute while you
// use the PC, and an hour off when none are left. They are in line to be searched meanwhile.
S.dblNext = 0; S.dblBusy = false;
async function dblTick() {
  if (S.dblBusy || Date.now() < S.dblNext || typeof PP_WATCH === 'undefined') return;
  S.dblBusy = true;
  try {
    const use = await ppGentle().catch(() => null), gentle = !!(use && use.gentle);
    // One time after the update: the old doubles, made by the look alone, go back in line now.
    if (!(await FC.meta.get('dblCheck'))) { await FC.findDoubles(); await FC.meta.set('dblCheck', new Date().toISOString()); }
    const r = await FC.doublesStep(PP_WATCH.matchPics, gentle ? 2 : 6);
    S.dblNext = Date.now() + (!r.left ? 3600000 : gentle ? 60000 : 20000);
  } catch (e) { S.dblNext = Date.now() + 10 * 60000; console.warn('PageProof doubles check:', e); }
  finally { S.dblBusy = false; }
}
async function libTick(k) {
  if (k.libCheck === false || S.libBusy || Date.now() < S.libNext) return;
  S.libBusy = true;
  try {
    const use = await ppGentle().catch(() => null);
    const gentle = !!(use && use.gentle);
    const r = await FC.libStep(gentle ? 5 : 20);
    S.libNext = Date.now() + (r.slow ? 10 * 60000 : !r.left ? 6 * 3600000 : gentle ? 60000 : 20000);
    // Smart big shoots: sort shoots into look-alike sets with the new looks (every 10 minutes at most).
    // It reads every photo, so a sort that took long (a big library, a smaller computer) comes back
    // later: at most a hundredth of the time goes to it (2026-12-23), up to every 3 hours.
    if (Date.now() - (S.sortAt || 0) > Math.max((r.done || r.none || S.sortNew ? 10 : 60) * 60000, Math.min(3 * 3600000, (S.sortMs || 0) * 100))) {
      const t0 = S.sortAt = Date.now(); S.sortNew = false;
      await FC.sortShoots().catch(e => console.warn('PageProof big shoots:', e));
      S.sortMs = Date.now() - t0;
    }
  } catch (e) { S.libNext = Date.now() + 10 * 60000; console.warn('PageProof whole library check:', e); }
  finally { S.libBusy = false; }
}

// 4.30.2 : Pause stops everything at once. The one-photo search closes with its search site
// tabs, a big search (the daily batch, New search...) stops and closes its tabs too, and the account
// details reader closes its tab (ui/fc-social.js). Nothing is lost: the photo that was being
// searched is still due, and the big search keeps the photos it finished and carries on with the
// rest after Resume.
async function pauseAll() {
  // The photo that was being searched goes back in line (first after Resume).
  for (const j of S.jobs) S.skip.delete(j.photoId);
  await stopJob('paused');
  await bgHold();
}
async function bgHold() {
  if (!BG.id) return;
  const id = BG.id, text = BG.text;
  if (BG.frame) BG.frame.remove();
  Object.assign(BG, { id: null, frame: null, text: '' });
  $('big').hidden = true;
  try {
    const all = await FC.storedLike('rsTabL:');
    for (const [k, v] of Object.entries(all)) if (k.startsWith('rsTabL:') && v === id) { await ppTabsFree(() => api.tabs.remove(+k.slice(7))).catch(() => {}); await api.storage.local.remove(k); }
  } catch (e) { /* nothing marked */ }
  S.held = { id, text };
  await api.storage.local.set({ fcFifty: { id, beat: 0, running: false } }).catch(() => {});
}
async function pausedText(tally, st) {
  const until = st.fcPauseUntil;
  const waiting = (await bgList()).length;
  const big = S.held && S.held.text ? ' The big search stopped at ' + S.held.text + ' and carries on from there.' : waiting ? ' ' + waiting + (waiting === 1 ? ' big search waits' : ' big searches wait') + ' too.' : '';
  const when = st.fcPauseAway ? 'Paused while you use this computer. Searching starts by itself 5 minutes after your last click or key, and pauses again when you come back.'
    : until ? 'Paused ' + FC.pauseWords(until) + '. Nothing is searched or checked, and no tabs open, until then (or until you press Resume). Then it picks up where it stopped.'
    : 'Paused. Nothing is searched or checked, and no tabs open, until you press Resume. Then it picks up where it stopped.';
  return when + big + ' ' + tally + '.';
}

// Stops one running photo search (only), or all of them.
async function stopJob(why, only) {
  const list = only ? [only] : S.jobs.slice();
  S.jobs = S.jobs.filter(j => !list.includes(j));
  if (list.some(j => j.id === S.cropG)) S.cropG = null;
  for (const j of list) {
    if (j.tab) { try { await ppTabsFree(() => api.tabs.remove(j.tab)); } catch (e) { /* closed */ } }
    // Its search site tabs too (closing the photo's page does not close them).
    try {
      const all = await FC.storedLike('rsTabL:');
      for (const [k, v] of Object.entries(all)) if (k.startsWith('rsTabL:') && v === j.id) { await ppTabsFree(() => api.tabs.remove(+k.slice(7))).catch(() => {}); await api.storage.local.remove(k); }
    } catch (e) { /* nothing marked */ }
  }
  if (why && list.length) console.info('PageProof Keep searching:', why);
}
// Opens the page that searches one photo. When the browser can't open a tab (someone is dragging
// one, or it is closing), the photo leaves the running list again: it used to stay there as
// "being searched" with nothing searching it, and held its search sites for 12 minutes.
async function openJobTab(j) {
  try { j.tab = (await ppOpenSearchTab(api.runtime.getURL('revsearch.html?job=' + j.id), S.win)).id; return true; } catch (e) {
    S.jobs = S.jobs.filter(x => x !== j);
    await RS_DB.del('jobs', j.id).catch(() => {});
    PP_GUARD.note('Keep searching, opening a search tab', e);
    return false;
  }
}
const firstCurrent = () => (S.jobs[0] && S.jobs[0].current) || null;
// 2026-12-10 (Ben's picks 1-6): Keep searching › Now shows Google Lens and Yandex + Bing in two
// boxes. Each lane says which photo it is searching (if any), when its next photo starts and the
// gap between photos. A first full search runs Google with Yandex and Bing on the same photo: the
// Yandex + Bing box then shows that photo too ("with Google").
function laneInfo() {
  try {
  const act = activeJobs();
  const gj = act.find(j => busyEngines(j).includes('google')) || null;
  const fj = act.find(j => busyEngines(j).some(e => e !== 'google')) || null;
  const cur = j => j && j.current ? { ...j.current, started: j.started } : null;
  const a = S.laneAt || {};
  return { g: { cur: cur(gj), at: a.g || 0, gap: a.gGap || 0 }, f: { cur: cur(fj), at: a.f || 0, gap: a.fGap || 0, withG: !!(fj && fj === gj) } };
  } catch (e) { return null; }
}
// 2026-12-07 (Ben's speed pick 2): a search site's lane is free as soon as its own tab is done
// (the photo's page reads, post checks and saving carry on behind). j.free = engines whose tab
// is done. A photo whose every site is done is only "finishing". At most 3 photos at once.
const busyEngines = j => j.engines.filter(e => !(j.free && j.free.has(e)));
const activeJobs = () => S.jobs.filter(j => busyEngines(j).length);
const MOST_JOBS = 3;
// What is running, in a sentence.
function runningText(tally) {
  const big = BG.id ? ' A big search runs alongside' + (BG.text ? ' (' + BG.text + ')' : '') + ', so Keep searching goes at half speed.' : '';
  const act = activeJobs(), fin = S.jobs.length - act.length;
  const finText = fin ? ' ' + (fin === 1 ? '1 more photo is' : fin + ' more photos are') + ' finishing (reading the pages it found).' : '';
  if (act.length > 1) return 'Searching 2 photos: ' + act.map(j => j.current.name + ' on ' + busyEngines(j).map(e => NAMES[e]).join(' and ')).join(', ') + '. ' + tally + '.' + finText + big;
  if (!act.length) return 'Finishing ' + (fin === 1 ? 'the last photo' : 'the last ' + fin + ' photos') + ' (reading the pages it found). ' + tally + '.' + big;
  return 'Searching one photo. ' + tally + '.' + finText + big;
}

// Housekeeping that only needs doing now and then.
// 2026-12-23: each chore stands on its own: one that fails no longer stops the ones after it.
// Google Drive not answering for a moment (often in the morning, while it starts up) is not an
// error to show: it goes in PageProof's own diary, and Drive is left alone for 5 minutes.
function driveHiccup(why) { S.driveWait = Date.now() + 5 * 60000; PP_GUARD.note('PageProof chores, Google Drive', why); }
async function chore(name, fn) {
  try { await fn(); } catch (e) {
    if (e && e.name === 'DriveError') driveHiccup(e.message);
    else console.warn('PageProof chores, ' + name + ':', e);
  }
}
async function chores() {
  const m = await FC.meta.get('chores') || {};
  const now = Date.now(), d = new Date();
  const ch = { ...m };
  // Once a week (Monday to Friday, 8 AM to 6 PM, when the computers are on): read every folder.
  // Otherwise every hour: this and last quarter's folders.
  const workTime = d.getDay() >= 1 && d.getDay() <= 5 && d.getHours() >= 8 && d.getHours() < 18;
  const driveOK = () => Date.now() >= (S.driveWait || 0);
  if (driveOK()) await chore('reading the photo folders', async () => {
    // Setup has just read every folder, so the first weekly check is a week after the first run.
    if (!m.full) ch.full = now;
    else if (workTime && now - m.full > 6.5 * 86400000) {
      // 4.64: the weekly check notes when it started, so if it is cut off (an update, the browser
      // closed) it carries on next time with the clients it had not read yet, instead of starting
      // again from the first one. A start more than 3 days old begins again.
      const since = m.fullStart && now - m.fullStart < 3 * 86400000 ? m.fullStart : now;
      if (since !== m.fullStart) await FC.meta.set('chores', { ...m, fullStart: since });
      ch.fullStart = since;
      await status('running', 'Reading every folder in Google Drive for new photos (weekly check' + (since < now ? ', carrying on where it stopped' : '') + ')…');
      S.reading = true;
      const r = await FC.scan({ full: true, background: true, since: since < now ? since : 0 }).finally(() => { S.reading = false; }); if (r.why) driveHiccup(r.why); if (!r.busy && !r.state) { ch.full = now; delete ch.fullStart; } else ch.fullStart = since;
      await FC.applyPendingFlags();
    } else if (now - (m.quick || 0) > 3600000) {
      S.reading = true;
      const r = await FC.scan({ full: false, background: true }).finally(() => { S.reading = false; }); if (r.why) driveHiccup(r.why); if (!r.busy && !r.state) ch.quick = now;
    }
  });
  // 2026-12-23: photos skipped as "moved or deleted" are looked for again every work day.
  if (driveOK() && workTime && now - (m.goneLook2 || 0) > 20 * 3600000) await chore('skipped photos', async () => { if ((await FC.driveState(true)) !== 'granted') return; const r = await FC.goneLook(); if (!r.more) ch.goneLook2 = now; });
  // 4.43: weak Maybes nobody answered in 30 days put themselves away (once a day).
  if (typeof FC_RULES !== 'undefined' && now - (m.weak || 0) > 20 * 3600000) await chore('weak Maybes', async () => { await FC_RULES.tidyWeak(); ch.weak = now; });
  // 2026-11-30: the sweep of Stolen sites was removed (found nothing in 30 days). Forget its old list once.
  if (!m.sweepGone) { await FC.meta.set('sweeps', null).catch(() => {}); ch.sweepGone = 1; }
  await chore('small steps', async () => {
    // New tools (picks): a credit line search and the watch list, one small step at a time,
    // only while Keep searching is on and in your hours. Not waited for: a slow Google page must never
    // hold up the Keep searching tab (PP_WATCH.step skips itself while the last one is still going).
    if (typeof PP_WATCH !== 'undefined' && (await FC.quietOK()).ok) PP_WATCH.step().catch(e => console.warn('PageProof watch:', e));
    // Video clients: the weekly repeat, and searches that could not finish (pp-video.js). Not waited for either.
    if (typeof PP_VIDEO !== 'undefined' && (await FC.quietOK()).ok) PP_VIDEO.step().catch(e => console.warn('PageProof video search:', e));
    // New videos of video clients: one account at a time, each once a day (pp-shelf.js).
    if (typeof PP_SHELF !== 'undefined' && (await FC.quietOK()).ok) PP_SHELF.step().catch(e => console.warn('PageProof video shelf:', e));
    // Pages that turned the background reader away, once each in a quiet tab (improvement pick 6). Not waited for either.
    if (typeof PP_CANT !== 'undefined') PP_CANT.step().catch(e => console.warn('PageProof quiet tab:', e));
  });
  // Who's behind new sites: one site at a time, only sites with copies you still care about.
  if (now - (m.owner || 0) > 120000) await chore('site owners', async () => {
    ch.owner = now;
    const known = new Set((await FC.DB.all('sites')).filter(f => !f.partial).map(f => f.site));
    const want = (await FC.allCopies()).find(c => c.status !== 'removed' && !known.has(c.site));
    if (want) await RS_LATE(FC.lookup(want.site, want.url), 90000, null);   // a slow site never holds Keep searching
    // 2026-12-17 (entity finder): sites read before the entity finder are read once more, slowly,
    // the ones with copies still New or Stolen first (one site a turn, only when no new site waits).
    else {
      const sites = new Map((await FC.DB.all('sites')).filter(f => !f.partial).map(f => [f.site, f]));
      const cs = (await FC.allCopies()).filter(c => (c.status === 'new' || c.status === 'stolen') && !c.acct);
      const old = cs.find(c => sites.has(c.site) && (sites.get(c.site).ev || 0) < FC.ENT_V);
      if (old) await RS_LATE(FC.lookup(old.site, old.url), 90000, null);
      // Pick 7: then one site's own Facebook page (every 10 minutes at most), if you allow account reads.
      else if (now - (m.sitefb || 0) > 600000 && (await api.storage.local.get('ppAcctRead').catch(() => ({}))).ppAcctRead !== false && !(globalThis.PP_PACE && PP_PACE.resting('https://www.facebook.com/'))) {
        ch.sitefb = now;
        const fbWant = cs.find(c => { const f = sites.get(c.site); return f && !f.fbAt && (f.social || []).some(u => /facebook\.com/i.test(u)); });
        if (fbWant) RS_LATE(FC.readSiteFacebook(fbWant.site), 120000, null).catch(() => {});   // not waited for
      }
    }
  });
  await chore('ad accounts', async () => {
    // 2026-12-23: Google's public list of ad sellers, once a week (big, so only when quiet work is allowed),
    // and the ads.txt file of sites read before then: one every 3 minutes, New and Stolen copies only,
    // sites that name no company first. Neither is waited for. The automatic checks never download the real list.
    if (typeof PP_ADS !== 'undefined' && (!navigator.webdriver || globalThis.PP_ADS_TEST) && (await FC.quietOK()).ok) {
      if (now - (m.ads || 0) > 1800000 && !PP_ADS.busy()) { ch.ads = now; PP_ADS.refresh().catch(e => console.warn('PageProof ad list:', e)); }
      if (now - (m.adtxt || 0) > 180000) {
        ch.adtxt = now;
        const F = new Map((await FC.DB.all('sites')).filter(f => !f.partial && !f.adTxt && (f.pages || []).length).map(f => [f.site, f]));
        const xs = F.size ? (await FC.allCopies()).filter(c => (c.status === 'new' || c.status === 'stolen') && !c.acct && F.has(c.site)) : [];
        const go = xs.find(c => !FC.siteCompany(F.get(c.site))) || xs[0];
        if (go) RS_LATE(FC.readAdsTxt(go.site), 60000, null).catch(() => {});
      }
    }
  });
  // 4.56.1: the country of new copies on .com and other sites whose ending says nothing.
  if (FC.fillCountries && now - (m.cc || 0) > 60000) await chore('countries', async () => { ch.cc = now; await FC.fillCountries(await FC.allCopies(), 6); });
  await FC.meta.set('chores', ch);
}

async function tick() {
  // A Pause or Resume that comes in while a step is running is not lost: one more step runs after it.
  if (S.ticking) { S.again = true; return; }
  if (await stale()) return;
  if (S.ticking) { S.again = true; return; }          // another step started while this one looked at the version
  S.ticking = true; S.stepMs = S.idleMs = 0;
  try { await step(); } catch (e) { console.warn('PageProof Keep searching', e); await status('waiting', 'Something went wrong. Trying again in a minute.'); } finally { S.ticking = false; S.gClaim = false; }
  if (S.again) { S.again = false; tick(); }
}
// Stability (2026-12-23): a step that waits for an answer that never comes (a page of the browser,
// Drive or a search site that went silent) used to stop Keep searching for the rest of the day. It
// still looked "running", because the "still here" note below is written on its own. Now that note
// (every 30 seconds) also counts how long a step has gone without a sign of life:
//  - 15 minutes (3 hours while the photo folders are read, which can really take long): written
//    in PageProof's own diary, and this tab loads itself again and carries on.
//  - An hour of getting the next big search ready (the daily batch reads its photos first): the same.
//  - No step at all for 3 minutes (the timer died): the next step is started from here.
// Only time the computer was awake counts, so a night asleep is never taken for a stuck step.
const STUCK_MS = 15 * 60000, STUCK_READ_MS = 3 * 3600000, STUCK_BIG_MS = 60 * 60000, NO_STEP_MS = 3 * 60000;
async function stuckCheck(ms) {
  if (reloading) return;
  S.bgMs = bgBusy ? S.bgMs + ms : 0;
  if (S.bgMs >= STUCK_BIG_MS) return startOver('Getting a big search ready', S.bgMs);
  if (!S.ticking) { S.idleMs += ms; if (S.idleMs >= NO_STEP_MS) { S.idleMs = 0; tick(); if (BG.id) bgShow(); else bgNext(); } return; }
  S.stepMs += ms;
  if (S.stepMs >= (S.reading ? STUCK_READ_MS : STUCK_MS)) return startOver('A step', S.stepMs);
}
async function startOver(what, ms) {
  reloading = true;
  PP_GUARD.note('Keep searching', what + ' got no answer for ' + Math.round(ms / 60000) + ' minutes, so the tab started again (' + ((S.lastSt && S.lastSt.state) || '') + ')');
  if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.stuck');
  await RS_LATE(stopJob('a step got no answer').catch(() => {}), 10000, null);
  await RS_LATE(Promise.all([PP_GUARD.diary(1), typeof PP_STATS !== 'undefined' ? PP_STATS.flush() : null]).catch(() => {}), 5000, null);   // both are written down before the page goes
  location.reload();
}
async function step() {
  const k = await FC.keep();
  await FC.pauseCheck();
  const st = await api.storage.local.get(['fcPause', 'fcPauseUntil', 'fcPauseAway', 'fcFifty', 'fcToday']);
  const today = st.fcToday && st.fcToday.day === new Date().toDateString() ? st.fcToday : { searched: 0, found: 0 };
  const tally = today.searched + ' photos searched today' + (today.found ? ', ' + today.found + ' new copies' : '');
  if (st.fcPause) { await pauseAll(); return status('paused', await pausedText(tally, st)); }
  S.held = null;
  if (!k.on) {
    await stopJob();
    if (BG.id) return status('fifty', 'A big search is running in this tab' + (BG.text ? ' (' + BG.text + ')' : '') + '. You can leave this tab and carry on working.');
    return status('off', 'Keep searching is off. Turn it on in Find copies › Keep searching.');
  }
  // 4.42 one search line (pick): a big search (the daily batch, New search, photos you picked)
  // no longer stops Keep searching. Both run; Keep searching goes at half speed meanwhile, and
  // skips the photos the big search is doing.
  const big = !!BG.id || fiftyRunning(st.fcFifty);
  // A search that runs over 12 minutes is stopped (its photo stays due).
  for (const j of S.jobs.slice()) if (Date.now() - j.started > 12 * 60000) await stopJob('took too long', j);
  // Big shoots test with "Test goes first" on (2026-12-04, Ben's pick 5): Keep searching starts
  // nothing new while that test searches. It carries on by itself when the test is done.
  if (BG.id && BG.bt && ((await api.storage.local.get('fcTestFirst')).fcTestFirst || []).includes(BG.bt)) {
    return status(S.jobs.length ? 'running' : 'fifty', 'Keep searching is waiting: ' + (BG.bt.startsWith('fewer:') ? 'the test of ' + BG.bt.slice(6) : 'a Big shoots test') + ' goes first' + (BG.text ? ' (' + BG.text + ')' : '') + '. It starts again by itself when the test is done.', { current: firstCurrent() });
  }
  const hw = await ppHardware();
  const most = big || (hw.limits.tabs || 1) < 2 ? 1 : 2;
  if (activeJobs().length >= most || S.jobs.length >= Math.min(MOST_JOBS, most + 1)) return status('running', runningText(tally), { current: firstCurrent() });
  if (!inHours(k)) return status(S.jobs.length ? 'running' : 'hours', S.jobs.length ? runningText(tally) : 'Waiting for your hours (' + (k.hours === 'all' ? 'all day' : (k.from ?? 8) + ':00 to ' + (k.to ?? 18) + ':00' + (k.weekdays !== false ? ', weekdays' : '')) + '). ' + tally + '.', { current: firstCurrent() });
  // 2026-12-15: no internet = nothing can be searched. Wait (a photo being searched is owed to
  // the sites that gave no answer, not counted against them) and carry on when it is back.
  if (await ppNetDown()) return status(S.jobs.length ? 'running' : 'nonet', S.jobs.length ? runningText(tally) : 'The internet is down, so searching is paused. Nothing is lost: it carries on by itself when the internet is back. ' + tally + '.', { current: firstCurrent() });
  const ds = await FC.driveState(true);
  if (ds === 'none') return status('setup', 'Connect your photos first: open Find copies and follow the 4 steps.');
  if (ds === 'prompt') {
    if (Date.now() - S.allowAsked > 3 * 3600000 && api.notifications) {
      S.allowAsked = Date.now();
      api.notifications.create('fcAllow', { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: 'PageProof needs one click', message: 'Your browser asks once after it restarts. Click here, then Allow, and Keep searching carries on.', priority: 1 });
    }
    return status('allow', 'Your browser needs one click to let PageProof read the photos again (it asks after every restart). Open Find copies and press Allow.');
  }
  if (ds === 'offline') { await api.storage.local.set({ fcDriveOffline: Date.now() }); return status('offline', 'Can\'t reach Google Drive, so searching is paused. Nothing is lost: it picks up where it left off.'); }
  const was = (await api.storage.local.get('fcDriveOffline')).fcDriveOffline;
  if (was) await api.storage.local.set({ fcDriveOffline: 0, fcDriveBack: Date.now() });
  // 2026-12-01: Drive answers again. Say so before the chores (an hourly folder read can take
  // minutes), so the old "needs one click" line doesn't stay up in the pop-up and Health.
  if (S.lastSt && ['allow', 'offline', 'setup', 'nonet'].includes(S.lastSt.state)) { S.picked = 0; await status(S.jobs.length ? 'running' : 'waiting', S.jobs.length ? runningText(tally) : (S.lastSt.state === 'nonet' ? 'The internet is back.' : 'Google Drive is connected.') + ' Getting the next photo ready… ' + tally + '.', { current: firstCurrent() }); }
  if (!activeJobs().length) await chores();
  // "While I'm using my PC: Pause searching" (a choice in Settings › Searching): no new photo
  // while you're at the PC. A photo already being searched finishes. Carries on a minute after
  // you step away.
  const use = await ppGentle().catch(() => null);
  if (use && use.pause) return status(S.jobs.length ? 'running' : 'using', S.jobs.length ? runningText(tally) : 'You\'re using your PC, so Keep searching waits. It carries on a minute after you step away. (Settings › Searching › While I\'m using my PC)', { current: firstCurrent() });
  const busy = await computerBusy();
  if (busy) return status(S.jobs.length ? 'running' : 'busy', S.jobs.length ? runningText(tally) : busy + ', so PageProof is waiting. It carries on when the computer calms down.', { current: firstCurrent() });
  libTick(k);
  libFullTick(k);
  dblTick();
  const rest = await RS_JOB.resting();
  const s = await RS_JOB.settings();
  const on = RS_JOB.ENGINES.filter(e => s.engines[e]);
  const broken = await FC.brokenEngines();
  const restingNow = on.filter(e => rest[e] || broken[e]);
  const restText = restingNow.map(e => NAMES[e] + (broken[e] ? ' looks broken and is resting until ' + time(broken[e]) : ' is resting until ' + time(rest[e]))).join('. ');
  // 4.111 (pick 3): the daily check. Once a day, before the first photo, a famous test photo
  // goes to every search site that is switched on (a site resting after a robot check is left
  // alone; one resting because it looked broken is tried, so it comes back as soon as it works).
  // 2026-12-10: "before the first photo" waited for no photo at all to be open, but with two lanes
  // a photo is nearly always finishing (reading the pages it found), so on a busy day the check never
  // ran (Ben's coworker: Google Lens failed all day, "Daily check: Not run yet" at 3 PM). Now it only
  // waits until no search site is busy.
  if (!activeJobs().length && await selfTestDue()) {
    const engines = on.filter(e => !rest[e]);
    if (engines.length && await selfTestStart(engines, tally)) return;
  }
  if (on.length && restingNow.length === on.length && !S.jobs.length) return status('resting', restText + '. A search site rests after an "are you a robot" check (30 minutes, longer if it asks again) (PageProof never tries to get past it), and for 6 hours if it stops giving results.');
  // The pace: minutes between photos (never faster than this computer allows), or the pace the
  // goal needs (4.42). Half speed while a big search runs.
  const order = ['Gentle', 'Steady', 'Faster'];
  const pace = order[Math.min(order.indexOf(k.pace), order.indexOf(hw.limits.pace))] || 'Steady';
  let gapMin = FC.PACE[pace], why = pace + ' pace';
  if (k.goal) {
    try {
      // Speed check round 4: every finished search made this read every photo again (about a
      // second on a big library). The pace for a goal only needs numbers up to 10 minutes old.
      if (!S.goalCov || Date.now() - S.goalCov.at > 600000) S.goalCov = { at: Date.now(), v: await FC.coverage() };
      const cov = S.goalCov.v;
      const g = FC.goalPlan(k, cov.first.never, hw.limits.pace);
      if (g && !g.done) { gapMin = g.gap; why = 'pace for your goal'; }
    } catch (e) { console.warn('PageProof Keep searching goal:', e); }
  }
  // Speed-ups: per-site lanes. Google keeps the pace; Yandex and Bing get a photo every half
  // pace. The speed ladder (pick, on Faster) makes both lanes faster after every calm hour
  // and slower after a robot check (FC.ladder).
  let gapG = gapMin * 60000, gapF = (on.includes('google') ? gapMin / 2 : gapMin) * 60000, lad = null;
  if (k.ladder !== false && pace === 'Faster' && gapMin <= FC.PACE.Faster) {
    lad = await FC.ladder(k);
    gapG = lad.gSec * 1000; gapF = (on.includes('google') ? lad.fSec / 2 : lad.fSec) * 1000;
    why = lad.held ? 'Steady pace on Google for the rest of today, after its "are you a robot" check' : 'speed step ' + (lad.g.step + 1) + ' of ' + (lad.top + 1) + ', 1 photo every ' + secText(lad.gSec);
  }
  // 2026-12-07 (Ben's speed pick 1): Yandex and Bing have their own speed on every pace. Their
  // lane steps up one step after each calm hour (90 s, 60 s, 45 s, 30 s) and drops 2 steps for
  // the day after a robot check, "too many requests" or a blank page from either (FC.ladder 'f').
  // Never slower than before. Google's pace does not change.
  let fLad = null;
  if (!lad && k.fLadder !== false && on.some(e => e !== 'google')) {
    try {
      const L = await FC.ladder(k, Date.now(), ['f']), fSec = FC.FLADDER[Math.min(L.f.step, FC.FLADDER.length - 1)];
      if (fSec * 1000 < gapF) { gapF = fSec * 1000; fLad = { step: L.f.step, sec: fSec }; }
    } catch (e) { /* the pace as before */ }
  }
  if (big) { gapG *= 2; gapF *= 2; why += ', half speed during the big search'; }
  // Gentle while you use a smaller PC (2026-11-30: keep searching no matter what, but slow
  // down on lower-end PCs): 1.5 times the gap between photos while you're at the PC.
  try {
    const use = await ppGentle();
    const hw = await ppHardware();
    if (use.gentle && !ppGentleLimits(hw.cores, hw.limits, hw.level).roomy) { gapG *= 1.5; gapF *= 1.5; why += ', a bit slower while you use this PC'; }
  } catch (e) { /* normal pace */ }
  const ladExtra = lad ? { ladder: { g: lad.g.step, f: lad.f.step, top: lad.top, gSec: lad.gSec, fSec: lad.fSec, cap: lad.g.cap } } : fLad ? { fLadder: fLad } : {};
  const usable = on.filter(e => !rest[e] && !broken[e]);
  const busyE = new Set(S.jobs.flatMap(busyEngines));
  if (S.cropG) busyE.add('google');                 // a finishing photo's close-crop try has Google
  const g = usable.includes('google'), fastE = usable.filter(e => e !== 'google');
  const now = Date.now();
  const gAt = S.lastG + gapG, fAt = S.lastF + gapF;
  S.laneAt = { g: gAt, f: fAt, gGap: gapG, fGap: gapF };
  const gReady = g && !busyE.has('google') && now >= gAt;
  const fReady = fastE.length > 0 && !fastE.some(e => busyE.has(e)) && now >= fAt;
  // The Google lane takes the next photo in line. The Yandex and Bing lane (Speed-ups, the team lead's
  // pick) gives never-searched photos a quick look, in the same order, then re-searches.
  const skip = new Set([...S.skip, ...S.bgSkip, ...S.jobs.map(j => j.photoId)]);
  let lane = null, p = null, owed = null, their = null;
  // 4.126 (Ben's picks 1, 3, 5): photos searched while a site rested owe that site a search. They
  // get every other turn on that site (new photos keep moving), and every turn when nothing else is due.
  const catchUp = async es => {
    if (!es.length) return null;
    const o = await FC.owedNext(es, skip).catch(() => null);
    return o && o.engines.length ? o : null;
  };
  // Search pick 3 (2026-12-23): 1 turn in 5 on each lane goes to a Stolen copy whose own version was
  // not searched yet, while there are any (once per copy on each site).
  const theirTurn = async es => {
    const t = await FC.theirNext(es, new Set([...S.bgSkip, ...S.jobs.map(j => j.photoId)])).catch(e => { console.warn('PageProof stolen version:', e); return null; });
    if (t) { their = t; p = t.photo; }
    return !!t;
  };
  if (gReady) {
    S.gClaim = true;                                 // no close-crop try may take Google meanwhile
    if (k.their !== false && (S.theirG = (S.theirG || 0) + 1) % 5 === 0 && await theirTurn(['google', ...(fReady ? fastE : [])])) lane = 'google';
    if (!lane && !S.lastCatchG) { owed = await catchUp(['google']); if (owed) { p = owed.p; lane = 'google'; } }
    // 2026-12-22: a photo Google just said "no matches" to (or hiccuped on) waits its 2 hours.
    if (!lane) { [p] = await FC.next(1, new Set([...skip, ...(await FC.owedWaiting('google').catch(() => []))])); if (p) lane = 'google'; }
    if (!lane && S.lastCatchG) { owed = await catchUp(['google']); if (owed) { p = owed.p; lane = 'google'; } }
    if (lane) S.lastCatchG = !!owed;
  }
  if (!lane && fReady && (most > 1 || !S.jobs.length)) {
    if (k.their !== false && (S.theirF = (S.theirF || 0) + 1) % 5 === 0 && await theirTurn(fastE)) lane = 'fast';
    if (!lane && !S.lastCatchF) { owed = await catchUp(fastE); if (owed) { p = owed.p; lane = 'fast'; } }
    if (!lane) { [p] = await FC.next(1, skip, { quick: true, high: !g }); if (p) lane = 'fast'; }
    if (!lane && S.lastCatchF) { owed = await catchUp(fastE); if (owed) { p = owed.p; lane = 'fast'; } }
    if (lane) S.lastCatchF = !!owed;
  }
  if (lane !== 'google') S.gClaim = false;
  if (!lane) {
    if (S.jobs.length) return status('running', runningText(tally), { current: firstCurrent(), ...ladExtra });
    if ((gReady || !g) && (fReady || !fastE.length)) return status('idle', 'Every photo is up to date. PageProof looks again every hour. ' + tally + '.', ladExtra);
    const at = Math.max(now + 1000, Math.min(g ? gAt : Infinity, fastE.length ? fAt : Infinity));
    // The ladder's short gaps (20 to 60 seconds) are shorter than the 30-second check: wake up on time.
    RCLOCK.cancel(S.wake); if (at - now < 30000) S.wake = RCLOCK.after(at - now + 200, tick);
    return status('waiting', 'Next photo at ' + time(at) + ' (' + why + '). ' + tally + '.' + (restText ? ' ' + restText + '.' : ''), { nextAt: at, ...ladExtra });
  }
  if (!their) S.skip.add(p.id);
  const pic = await FC.readPhoto(p, { burst: !owed && !their });
  if (pic.error) {
    if (their) await FC.theirStarted(their.copy.id, true).catch(() => {});   // tried again later
    // Could not be opened: it goes on the Skipped photos list (with the reason) and the line moves on.
    // A burst frame that waits behind its twin goes straight on to the next photo.
    if (pic.burst) return RCLOCK.after(1500, tick);
    // 2026-12-24: skipped for a reason of its own (moved, too long an address, broken): nothing was searched,
    // so the next photo goes right away instead of at the next 30-second check.
    if (!pic.soft) RCLOCK.after(1500, tick);
    return status(S.jobs.length ? 'running' : 'waiting', pic.soft ? 'Google Drive did not hand over ' + p.name + '. It is tried again later.' : 'Skipped ' + p.name + '. See why in Find copies › Skipped photos.', { current: firstCurrent() });
  }
  // Pause pressed while the photo was being read: it is not searched (and stays due).
  if ((await api.storage.local.get('fcPause')).fcPause) { if (!their) S.skip.delete(p.id); return; }
  // Which sites: the Yandex and Bing lane uses those two. The Google lane adds them when they are
  // free, unless they gave this never-searched photo a quick look in the last 60 days.
  const firstTime = !FC.searchedOnce(p);
  const looked = firstTime && p.quickAt && Date.now() - Date.parse(p.quickAt) < 60 * 864e5;
  const engines = their ? their.engines : owed ? owed.engines : lane === 'fast' ? fastE : ['google', ...(fReady && !looked ? fastE : [])];
  // Look-alike frames (Speed-ups, the chosen pick): frames from the same shoot that look almost the
  // same come along, and every link found is checked against them too.
  let alike = [];
  if (firstTime && !owed && !their) {
    try { p.look = p.look || await FC.lookHash(pic.blob); alike = await FC.alikeFrames(p, p.look); } catch (e) { console.warn('PageProof look-alike frames:', e); }
  }
  // Next round pick 1: a full search that finds nothing tries once more with a close crop, at
  // most once every 180 days for each photo.
  pic.cropOk = !p.cropAt || Date.now() - Date.parse(p.cropAt) > 180 * 864e5;
  // 2026-12-23 (Ben's search pick 4): 1 in 10 of those photos, and four kinds of second try take
  // turns (FC.cropTurn says which). A switch in Keep searching › Settings turns it off.
  if (their) {
    pic.cropOk = '';
    pic.cropBlob = their.blob; pic.theirs = { id: their.copy.id, site: their.site };   // their version is searched, the client's photo checks
  } else if (pic.cropOk) {
    const words = FC.searchWords(p.name, p.client);
    pic.cropOk = await FC.cropTurn(k, words);
    if (pic.cropOk === 'name') pic.cropWords = words;
  }
  if (!their) pic.first = firstTime;   // first search or a repeat (counted in How PageProof is doing)
  const job = await RS_JOB.create([pic], { kind: 'keep', auto: true, engines, alike });
  if (!job) return status('resting', restText || 'No search sites are switched on. Tick them in Find copies › New search.');
  if (their) await FC.theirStarted(their.copy.id).catch(() => {});
  const j = { id: job.id, tab: null, started: Date.now(), photoId: p.id, engines: job.engines,
    current: { id: p.id, name: p.name, client: p.client || '', owed: !!owed, sub: (p.client || 'Client unknown') + ' · ' + (their ? 'the version on ' + their.site + ' on ' : owed ? 'catching up on ' : lane === 'fast' && firstTime ? 'quick look on ' : 'on ') + job.engines.map(e => NAMES[e]).join(', ') + (alike.length ? ' · with ' + alike.length + ' look-alike frame' + (alike.length > 1 ? 's' : '') : ''), thumb: pic.thumb } };
  S.jobs.push(j);
  if (job.engines.includes('google')) S.lastG = Date.now();
  if (job.engines.some(e => e !== 'google')) S.lastF = Date.now();
  if (typeof PP_STATS !== 'undefined') PP_STATS.ran('keep');
  if (owed && typeof PP_STATS !== 'undefined') for (const e of owed.engines) PP_STATS.add('keep.catch.' + e);
  if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.lane.' + (their ? 'their' : lane === 'fast' ? (firstTime ? 'quick' : 'fast') : job.engines.length > 1 ? 'all' : 'google'));
  // Pinned: a small icon at the left of the tab bar instead of a full tab.
  try { S.win = (await api.tabs.getCurrent()).windowId; } catch (e) { /* not in a tab */ }   // the tab may have been dragged to another window
  if (!(await openJobTab(j))) {                      // searching window (4.57)
    if (their) await FC.theirStarted(their.copy.id, true).catch(() => {}); else S.skip.delete(p.id);
    RCLOCK.after(20000, tick);
    return status(S.jobs.length ? 'running' : 'waiting', S.jobs.length ? runningText(tally) : 'The browser could not open a search tab just now. Trying again in a moment. ' + tally + '.', { current: firstCurrent() });
  }
  if ((await api.storage.local.get('fcPause')).fcPause) { await stopJob('paused'); return; }
  await status('running', runningText(tally), { current: firstCurrent(), ...ladExtra });
  // The other lane may be free straight away (Google busy, Yandex and Bing due). It starts 8
  // seconds later (pick, 2026-11-30), so two search pages don't load at the same moment.
  if (activeJobs().length < most) RCLOCK.after(8000, tick);
}

// ---------------------------------------------------------------- the daily check (4.111, pick 3)
// The Earth seen from Apollo 17 (NASA, public domain): one of the most copied photos there is,
// so every search site should always find many pages with it. Not one of your photos: nothing
// it finds goes to Copies found.
const SELFTEST_PICS = ['https://upload.wikimedia.org/wikipedia/commons/thumb/9/97/The_Earth_seen_from_Apollo_17.jpg/500px-The_Earth_seen_from_Apollo_17.jpg',
  'https://upload.wikimedia.org/wikipedia/commons/thumb/9/97/The_Earth_seen_from_Apollo_17.jpg/330px-The_Earth_seen_from_Apollo_17.jpg'];
async function selfTestDue() {
  const t = (await api.storage.local.get('ppSelfTest')).ppSelfTest || {};
  if (t.off) return false;
  if (t.day === new Date().toDateString()) return false;
  if (t.tryAt > Date.now()) return false;              // the test photo could not be fetched, or a second try is waiting
  // 2026-12-10 (Ben: "Yandex needs a look" the moment he opened his browser): not in the first
  // 5 minutes after the browser starts. The network, Edge's restored tabs and the sites' cookies
  // are still settling then, so a site can give no answer although nothing is wrong with it.
  const up = (await api.storage.local.get('ppStartedAt')).ppStartedAt || 0;
  return !(up && Date.now() - up < SELFTEST_WARMUP);
}
const SELFTEST_WARMUP = 5 * 60000;
async function selfTestStart(engines, tally) {
  let blob = null;
  for (const u of SELFTEST_PICS) {
    try { const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(30000) }); if (r.ok && /^image\//.test(r.headers.get('content-type') || '')) { blob = await r.blob(); break; } } catch (e) { /* try the next */ }
  }
  const old = (await api.storage.local.get('ppSelfTest')).ppSelfTest || {};
  if (!blob) { await api.storage.local.set({ ppSelfTest: { ...old, tryAt: Date.now() + 3600000 } }); return false; }
  // The second try (a site gave no answer the first time) only goes to those sites. One that is
  // resting now keeps the first try's answer and nothing is reported.
  if (old.retried === new Date().toDateString() && (old.retryEngines || []).length) {
    engines = engines.filter(e => old.retryEngines.includes(e));
    if (!engines.length) { await api.storage.local.set({ ppSelfTest: { ...old, day: new Date().toDateString(), at: Date.now(), res: { ...(old.firstRes || {}), ...Object.fromEntries(old.retryEngines.map(e => [e, -3])) }, retryEngines: null, firstRes: null } }); return false; }
  }
  let pic;
  try { pic = await RS_JOB.prepare(new File([blob], 'photo.jpg', { type: blob.type }), { selftest: true }); } catch (e) { pic = { error: String(e) }; }
  if (!pic || pic.error) { await api.storage.local.set({ ppSelfTest: { ...old, tryAt: Date.now() + 3600000 } }); return false; }
  const job = await RS_JOB.create([pic], { kind: 'keep', auto: true, engines, selftest: true });
  if (!job) return false;
  await api.storage.local.set({ ppSelfTest: { ...old, day: new Date().toDateString(), started: Date.now(), tryAt: 0, job: job.id, engines: job.engines } });
  const j = { id: job.id, tab: null, started: Date.now(), photoId: 'selftest', engines: job.engines,
    current: { id: 'selftest', name: 'Daily check (a test photo, not yours)', sub: 'Making sure ' + job.engines.map(e => NAMES[e]).join(', ') + ' still work', thumb: pic.thumb } };
  S.jobs.push(j);
  if (job.engines.includes('google')) S.lastG = Date.now();
  if (job.engines.some(e => e !== 'google')) S.lastF = Date.now();
  try { S.win = (await api.tabs.getCurrent()).windowId; } catch (e) { /* not in a tab */ }
  if (!(await openJobTab(j))) { await api.storage.local.set({ ppSelfTest: { ...old, tryAt: Date.now() + 10 * 60000 } }); return false; }
  await status('running', runningText(tally), { current: firstCurrent() });
  return true;
}

// ---------------------------------------------------------------- big searches (4.11)
// Searches you start yourself (New search, the daily batch, photos picked in Your photos) run here, in a
// hidden frame, one at a time, in the order they were started. Nothing opens in front of you, and
// the page you started them from can be closed. All searches shows how far each one is.
const BG = { id: null, frame: null, since: 0, text: '', bt: '' };
async function bgList() { return (await api.storage.local.get('fcBgJobs')).fcBgJobs || []; }
const bgDrop = id => RS_JOB.line(q => q.filter(x => x !== id));
function bgDone() {
  if (BG.frame) BG.frame.remove();
  const id = BG.id;
  Object.assign(BG, { id: null, frame: null, text: '', bt: '', sign: '', still: 0 });
  S.bgSkip = new Set();
  btTold(id).catch(e => console.warn('PageProof big shoots test notice:', e));
  fewTold(id).catch(e => console.warn('PageProof client test notice:', e));
  $('big').hidden = true;
  api.storage.local.set({ fcFifty: { id, beat: 0, running: false } }).catch(() => {});
  FC.backupCopiesSoon();
  bgDrop(id).then(() => RCLOCK.after(2000, () => { bgNext(); tick(); }));
}
// Big shoots test (2026-12-04, Ben's pick 6): when the last search of a test is done, a Windows
// notice says so with the headline result. Clicking it opens the report.
async function btTold(jobId) {
  if (typeof PP_BIGTEST === 'undefined' || !jobId) return;
  const job = await RS_DB.get('jobs', jobId).catch(() => null);
  if (!job || !job.bigTest) return;
  const x = await PP_BIGTEST.finishCheck(job.bigTest.id);
  if (!x || !api.notifications) return;
  api.notifications.create('btDone:' + x.t.id, { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: x.smart ? 'PageProof · Big shoots test: Smart side done' : 'PageProof · Big shoots test finished',
    message: (x.t.hide ? 'Test shoot' : x.t.name || x.t.folder || 'Test shoot') + ': ' + PP_BIGTEST.headline(x.r) + ' Click to open the report.', priority: 1 });
}
// Search fewer photos (2026-12-21): after each shoot of a client's test, look if the answer is clear.
// If so the rest of the test is not searched, and a notice says what came out.
async function fewTold(jobId) {
  if (typeof PP_FEWER === 'undefined' || !jobId) return;
  const job = await RS_DB.get('jobs', jobId).catch(() => null);
  if (!job || !job.fewer) return;
  const x = await PP_FEWER.testCheck(job.fewer.client);
  if (!x || !x.now || !api.notifications) return;
  api.notifications.create('fwDone:' + job.fewer.client, { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: 'PageProof · Test of ' + job.fewer.client + ' finished', message: PP_FEWER.testLine(x.r, true) + ' Click to open it.', priority: 1 });
}
// 4.126 (Ben's pick 2): a big search that skipped a search site because it rested goes back in
// the line once the rest is over (2 minutes after), and searches only that site's skipped photos.
// Their new finds are added like any others. At most 3 times for one search; never after Stop.
async function restRetryDue() {
  const st = await api.storage.local.get(['fcRestRetry', 'fcRest']);
  const list = st.fcRestRetry || [], rest = st.fcRest || {}, now = Date.now();
  if (!list.length) return;
  const keep = [];
  for (const r of list) {
    if ((rest[r.engine] || 0) + 2 * 60000 > now || (r.at || 0) + 2 * 60000 > now) { keep.push(r); continue; }
    const job = await RS_DB.get('jobs', r.job).catch(() => null);
    // Big shoots test searches (2026-12-04, Ben): every photo that missed a resting site is searched
    // with it again when the rest is over, as often as it takes, at the normal pace from then on.
    if (!job || job.stoppedAt || (job.restRetry || 0) >= (job.bigTest || job.fewer ? 20 : 3) || !(job.engines || []).includes(r.engine)) continue;
    if (job.bigTest || job.fewer) job.speed = 'normal';
    let n = 0;
    for (const p of job.pics) {
      const run = p.runs && p.runs[r.engine];
      if (p.skipped || !run || run.state !== 'skip') continue;
      run.state = 'wait'; delete run.why; p.ingested = false; delete p.healthNoted; n++;
    }
    if (!n) continue;
    delete job.finished; job.started = false; job.restRetry = (job.restRetry || 0) + 1;
    await RS_DB.put('jobs', job.id, job);
    await RS_JOB.line(q => (q.includes(job.id) ? q : [...q, job.id]));
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('big.restRetry', n);
  }
  await api.storage.local.set({ fcRestRetry: keep });
}
let bgBusy = false;
async function bgNext() {
  if (bgBusy || reloading) return;
  if ((await api.storage.local.get('fcPause')).fcPause) return;
  bgBusy = true;
  try {
    await fiftyWanted();
    if (BG.id) return;
    await restRetryDue().catch(e => console.warn('PageProof big search catch-up:', e));
    for (const id of await bgList()) {
      const job = await RS_DB.get('jobs', id).catch(() => null);
      // Deleted, or already finished (its frame said so just before a reload): off the list.
      if (!job || (job.finished && job.pics.every(p => p.ingested || !job.engines.some(e => p.runs[e].state === 'done')))) { await bgDrop(id); continue; }
      // 4.42: Keep searching carries on (at half speed) and leaves this search's photos alone.
      S.bgSkip = new Set(job.pics.map(p => p.fcId).filter(Boolean));
      if ((await api.storage.local.get('fcPause')).fcPause) return;
      Object.assign(BG, { id, since: Date.now(), text: '', bt: (job.bigTest && job.bigTest.id) || (job.fewer && 'fewer:' + job.fewer.client) || '' });
      const f = document.createElement('iframe');
      f.src = 'revsearch.html?job=' + encodeURIComponent(id) + '&bg=1';
      f.title = 'Big search'; f.style.display = 'none';
      document.body.append(f); BG.frame = f;
      bgShow(job);
      setTimeout(tick, 1000);
      return;
    }
    closeIfIdle();
  } finally { bgBusy = false; }
}
// The card shows how far the big search is.
async function bgShow(job) {
  if (!BG.id) return;
  job = job || await RS_DB.get('jobs', BG.id).catch(() => null);
  if (!job) return;
  const done = job.pics.filter(p => Object.values(p.runs).every(r => !['wait', 'go', 'captcha'].includes(r.state))).length;
  const check = job.pics.some(p => Object.values(p.runs).some(r => r.state === 'captcha'));
  BG.text = done + ' of ' + job.pics.length + ' photos done';
  $('big').hidden = false;
  $('bigText').textContent = (job.kind === 'fifty' ? 'Today\'s ' + job.pics.length : 'A search of ' + job.pics.length + (job.pics.length === 1 ? ' photo' : ' photos')) + ': ' + BG.text + (check ? '. A search site wants a quick check (see the notice, or All searches).' : '.');
  $('bigBar').style.width = Math.round(done / Math.max(1, job.pics.length) * 100) + '%';
  if (await bgStuck(job)) return;
  // A search that finished but never said so (for example its last photo could not be added):
  // after 10 minutes it is let go, so the line never gets stuck. A search you stopped is let go
  // after 3 minutes (his next search sat "waiting for the pinned tab" behind a stopped one
  // that was still checking links). Links not checked by then are checked when you open it.
  // Another search waiting in line is let through after 3 minutes too.
  const hold = job.stoppedAt || (job.finished && (await bgList()).some(x => x !== job.id)) ? 3 : 10;
  if (job.finished && Date.now() - Date.parse(job.finished) > hold * 60000) bgDone();
}
// Stability (2026-12-23): a big search whose hidden page broke, or waits for something that never comes,
// held up the whole line for good and kept Keep searching at half speed. Now, when nothing at all
// has changed in it for 20 minutes (looked at every 10 seconds; not while it waits for you at a robot
// check, for a resting site or for the internet), its page is opened again and carries on with what is
// left. When that did not help twice, the search is let go: what it found is kept, the photos it did
// not get to say so (All searches can search them again), and the next one in line starts.
const BG_STILL = 120;                               // looks of 10 seconds
async function bgStuck(job) {
  if (job.finished || job.stoppedAt) return false;
  const runs = job.pics.flatMap(p => Object.values(p.runs));
  const sign = runs.map(r => r.state + (r.at || '')).join() + '|' + job.pics.reduce((n, p) => n + p.links.length, 0) + '|' + job.pics.reduce((n, p) => n + p.links.filter(l => l.sv).length + p.links.filter(l => l.pv || l.ev).length, 0) + '|' + job.pics.filter(p => p.ingested).length;
  if (sign !== BG.sign || runs.some(r => r.state === 'captcha')) { BG.sign = sign; BG.still = 0; return false; }
  BG.still = (BG.still || 0) + 1;
  if (BG.still < BG_STILL) return false;
  if (await ppNetDown()) { BG.still = 0; return false; }
  BG.still = 0;
  const id = BG.id, tries = (BG.tries = BG.tries && BG.tries.id === id ? BG.tries : { id, n: 0 });
  PP_GUARD.note('Big search', 'Nothing moved for 20 minutes, ' + (tries.n < 2 ? 'so its page was opened again' : 'so it was let go'));
  if (typeof PP_STATS !== 'undefined') PP_STATS.add('big.stuck');
  if (tries.n++ < 2) { const f = BG.frame, src = f && f.src; if (f) { f.src = 'about:blank'; setTimeout(() => { if (BG.frame === f) f.src = src; }, 500); } return true; }
  if (BG.frame) { BG.frame.remove(); BG.frame = null; }
  for (const r of runs) if (['wait', 'go'].includes(r.state)) { r.state = 'fail'; r.why = 'The search got stuck here. Search it again.'; }
  job.finished = new Date().toISOString();
  await RS_DB.put('jobs', job.id, job);
  bgDone();
  return true;
}
// Keep searching switched off and no big search left: this tab is not needed.
async function closeIfIdle() {
  if (BG.id || (await bgList()).length || (await api.storage.local.get('fcFiftyWant')).fcFiftyWant) return;
  const k = await FC.keep();
  if (!k.on) window.close();
}
// Daily batch at the time you picked: the background asks this tab to start it, so no PageProof
// page has to open (4.11). Needs Google Drive's OK (once after each browser restart).
async function fiftyWanted() {
  const w = (await api.storage.local.get('fcFiftyWant')).fcFiftyWant;
  if (!w) return;
  if (Date.now() - w > 12 * 3600000) { await api.storage.local.remove('fcFiftyWant'); return; }
  const ds = await FC.driveState(true);
  if (ds !== 'granted') {
    if (ds === 'prompt' && Date.now() - S.allowAsked > 3 * 3600000 && api.notifications) {
      S.allowAsked = Date.now();
      api.notifications.create('fcAllow', { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: 'Daily batch is waiting for one click', message: 'Your browser asks once after it restarts. Click here, then Allow, and the daily batch starts by itself.', priority: 1 });
    }
    return;
  }
  // 4.64: the ask stays until the search is in line, so an update while the photos are being got
  // ready from Google Drive (it can take a few minutes) starts it again instead of losing it.
  const k = await FC.keep();
  const n = Math.min(k.perDay, 100);
  await status('running', 'Getting today\'s ' + n + ' photos ready from Google Drive…');
  const pics = [], used = new Set();
  // 2026-12-24: photos that can't be opened don't take a place in the batch: more are asked for, up to
  // 6 times, unless Google Drive itself doesn't answer.
  for (let round = 0; round < 6 && pics.length < n; round++) {
    const ps = await FC.next(n - pics.length + 10, used, { first: k.fiftyWhich === 'first', hold: true });
    if (!ps.length) break;
    let soft = 0, good = 0;
    for (const p of ps) used.add(p.id);
    if (round) await api.storage.local.set({ fcHold: { at: Date.now(), ids: [...used] } }).catch(() => {});   // the ones already read stay held too
    for (const p of ps) {
      if (pics.length >= n) break;
      const pic = await FC.readPhoto(p);
      if (!pic.error) { pics.push(pic); good++; } else if (pic.soft) soft++;
    }
    if (soft && !good) break;
  }
  if ((await api.storage.local.get('fcFiftyWant')).fcFiftyWant !== w) return;   // asked again or stopped meanwhile
  if (!pics.length) { await api.storage.local.remove(['fcHold', 'fcFiftyWant']).catch(() => {}); return; }
  const job = await RS_JOB.create(pics, { kind: 'fifty' });
  api.storage.local.remove('fcHold').catch(() => {});
  if (job) await RS_JOB.queue(job.id);
  await api.storage.local.remove('fcFiftyWant');
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const done = msg && msg.type === 'fcAutoDone' && S.jobs.find(j => j.id === msg.job);
  if (done) {
    S.jobs = S.jobs.filter(j => j !== done); if (S.cropG === done.id) S.cropG = null; RCLOCK.after(2000, tick);
    // The search tab closes straight away, so this window writes the text copy of the finds
    // (Documents › PageProof › found-copies.txt).
    FC.backupCopiesSoon();
  }
  if (msg && msg.type === 'fcBgDone' && msg.job === BG.id) bgDone();
  // Speed pick 2: a photo's search site tabs are done, so those sites may take the next photo.
  const lj = msg && (msg.type === 'fcLaneFree' || msg.type === 'fcLaneAsk') && S.jobs.find(j => j.id === msg.job);
  if (msg && msg.type === 'fcLaneFree') {
    if (lj) { lj.free = new Set([...(lj.free || []), ...(msg.engines || [])]); }
    if ((msg.engines || []).includes('google') && S.cropG === msg.job) S.cropG = null;
    RCLOCK.after(1500, tick);
    return false;
  }
  // A finishing photo's close-crop try asks for Google: only when no other photo has it. It counts
  // as a Google turn, so the pace between Google searches stays as set.
  if (msg && msg.type === 'fcLaneAsk') {
    const gBusy = S.gClaim || (S.cropG && S.cropG !== msg.job) || S.jobs.some(j => j !== lj && busyEngines(j).includes('google'));
    const ok = !!lj && !gBusy;
    if (ok) { S.cropG = msg.job; S.lastG = Date.now(); }
    sendResponse({ ok }); return false;
  }
  if (msg && msg.type === 'fcRunnerPing') { sendResponse({ ok: true, win: S.win, ver: MY_VER, tab: S.me }); return false; }
  return false;
});
api.tabs.onRemoved.addListener(id => { const gone = S.jobs.find(j => j.tab === id); if (gone && S.cropG === gone.id) S.cropG = null; S.jobs = S.jobs.filter(j => j.tab !== id); });
api.storage.onChanged.addListener(ch => {
  // Flags, priority clients or folders changed: work out the line again.
  if (ch.fcQueueDirty) { FC.resetQueue(); S.skip = new Set(S.jobs.map(j => j.photoId)); }
  if (ch.fcKeep && ch.fcKeep.newValue && !ch.fcKeep.newValue.on) { stopJob().finally(closeIfIdle); return; }
  if (ch.fcBgJobs || ch.fcFiftyWant) bgNext();
  // Pause: stop at once (even in the middle of a step). Resume: carry on straight away.
  if (ch.fcPause) {
    if (ch.fcPause.newValue) pauseAll().then(async () => { const g = await api.storage.local.get(['fcToday', 'fcPauseUntil', 'fcPauseAway']), t = g.fcToday; const n = t && t.day === new Date().toDateString() ? t.searched : 0; status('paused', await pausedText(n + ' photos searched today', g)); });
    // Resume: say so at once. Before, the tab still said Paused for the few seconds the first
    // photo took to start, so Resume looked like it had done nothing.
    else { S.held = null; status('waiting', 'Carrying on where it stopped…'); bgNext(); }
  }
  // Skip (Keep searching › Now): the photo being searched stops and the line moves straight on.
  // FC.next leaves it out for an hour; it is still due, so it comes back after that.
  if (ch.fcSkipLater && ch.fcSkipLater.newValue) skipNow(ch.fcSkipLater.newValue);
  if (ch.fcAcctRead) { S.acct = ch.fcAcctRead.newValue; if (S.lastSt && !S.ticking) status(S.lastSt.state, S.lastText, S.lastExtra || {}); }
  if (ch.fcKeep || ch.fcPause) tick();
});
async function skipNow(g) {
  const now = Date.now(), hit = S.jobs.filter(j => g[j.photoId] > now);
  if (!hit.length) return;
  for (const j of hit) {
    await stopJob('skipped for now', j);
    S.skip.delete(j.photoId);
    // Its lane is free at once, so the next photo starts straight away (not after the pace's wait).
    if (j.engines.includes('google')) S.lastG = 0; else S.lastF = 0;
  }
  await status(S.jobs.length ? 'running' : 'waiting', 'Skipped ' + hit.map(j => j.current.name).join(', ') + ' for now. It comes back later. Starting the next photo…', { current: firstCurrent() });
  tick();
}
// Every hour the line is worked out again from scratch.
// The "every photo once" count is redone too, so Home and the client-finished note stay fresh.
setInterval(() => { FC.resetQueue(); S.skip = new Set(S.jobs.map(j => j.photoId)); FC.coverage().catch(() => {}); }, 3600000);
$('pause').onclick = async () => {
  const p = (await api.storage.local.get('fcPause')).fcPause;
  if (p) await FC.resume(); else await api.storage.local.set({ fcPause: Date.now(), fcPauseUntil: 0, fcPauseAway: false });
};
$('open').onclick = e => { e.preventDefault(); api.tabs.create({ url: api.runtime.getURL('app.html#keep') }); };

(async () => {
  // Only one Keep searching window at a time: if another one holds the lock, this one closes.
  if (navigator.locks) {
    const hold = opts => new Promise(res => navigator.locks.request('pageproof-keep-searching', opts, lock => { res(!!lock); return lock ? new Promise(() => {}) : null; }));
    let mine = await hold({ ifAvailable: true });
    if (!mine) {
      // Another Keep searching tab has it. If that one answers and runs this same version, it
      // carries on and this one closes. If it is silent or on an old version (left over from
      // before an update), this one takes over.
      const other = await Promise.race([api.runtime.sendMessage({ type: 'fcRunnerPing' }).catch(() => null), new Promise(r => setTimeout(() => r(null), 3000))]);
      if (other && other.ok && other.ver === MY_VER) { window.close(); return; }
      mine = await hold({ steal: true });
    }
  }
  try { const me = await api.tabs.getCurrent(); S.win = me.windowId; S.me = me.id; } catch (e) { /* not in a tab */ }
  // 2026-12-03: say "Starting" straight away (the first full round can take a while after a
  // browser start), so no page keeps showing "Keep searching is stopped" while this tab runs.
  status('starting', 'Starting the search window…').catch(() => {});
  // Close any other Keep searching tab (an old one from before an update).
  try { const me = api.runtime.getURL('runner.html'); const others = (await api.tabs.query({})).filter(t => t.id !== S.me && (t.url || '').startsWith(me)); if (others.length) { await api.storage.local.set({ ppRunnerQuit: Date.now() }); await new Promise(r => setTimeout(r, 300)); } for (const t of others) if (t.id !== S.me && (t.url || '').startsWith(me)) api.tabs.remove(t.id).catch(() => {}); } catch (e) { /* no tab list */ }
  if (!(await api.storage.local.get('ppRunVer')).ppRunVer) await api.storage.local.set({ ppRunVer: MY_VER });
  await RS_LISTS.load().catch(() => {});
  S.acct = (await api.storage.local.get('fcAcctRead')).fcAcctRead || null;
  try { const pu = (await api.storage.local.get('ppPickedUp')).ppPickedUp; if (pu && Date.now() - (pu.at || 0) < 10 * 60000) S.picked = pu.at; } catch (e) { /* no note */ }
  FC.movePics().catch(() => {});
  // 4.15: closing this tab asks first ("Leave site?"). The browser only shows that box after
  // someone has clicked in the tab. PageProof itself closing or reloading it never asks.
  // 4.30.2: the browser only shows "Leave site?" after someone clicked in the tab, and logs an error
  // (shown on edge://extensions) when a page asks without that click. So it only asks after one.
  const clicked = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
  addEventListener('beforeunload', e => { if (!reloading && !S.quit && clicked()) { e.preventDefault(); e.returnValue = ''; } });
  api.storage.onChanged.addListener(ch => { if (ch.ppRunnerQuit) S.quit = true; });
  tick();
  // "Until I step away": back at the computer = paused at once, not at the next 30-second step.
  ppOnUseChange(() => { FC.pauseCheck().catch(() => {}); });
  RCLOCK.every(30000, tick);
  bgNext();
  RCLOCK.every(10000, () => { if (BG.id) bgShow(); else bgNext(); });
  // "Still here", every 30 seconds, even in the middle of a long job (the weekly read of every
  // folder can take many minutes). Without it the background thought this window had closed and
  // kept opening a new one, which closed itself again straight away, about once a minute.
  let beatAt = Date.now();
  setInterval(() => { const ms = Math.min(90000, Date.now() - beatAt); beatAt = Date.now(); stuckCheck(ms).catch(() => {}); if (S.lastSt) api.storage.local.set({ fcStatus: { ...S.lastSt, beat: Date.now() } }).catch(() => {}); }, 30000);
  // One minute at a time, what Keep searching was doing (How PageProof is doing › Keep searching).
  FC.freezeWatch(() => 'Keep searching tab', true);
  setInterval(() => { if (S.lastSt && !reloading) PP_STATS.minute(S.lastSt.state); }, 60000);
  // The weekly stats file (Friday at 5:30 PM, or the next time this tab runs after that).
  setInterval(() => { if (typeof PP_REPORT !== 'undefined') PP_REPORT.weeklyMaybe().catch(() => {}); }, 15 * 60000);
  setTimeout(() => { if (typeof PP_REPORT !== 'undefined') PP_REPORT.weeklyMaybe().catch(() => {}); }, 90000);
})();
