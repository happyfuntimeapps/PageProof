// How strong is this computer? PageProof reads the processor and memory and picks a level,
// so photo checks and search tabs never slow the computer down. Used by the pages and the background.
//
// The level only sets how much work PageProof does ON THIS COMPUTER at once (photo checks,
// pictures downloaded and opened, search tabs open). It never makes the search sites get asked
// faster than the chosen search speed allows: that is limited on purpose so they don't show
// "are you a robot" checks, and PageProof never tries to get past one.
//   checks: photo checks at a time (one background worker each)
//   tabs:   search tabs open at once (all sites together; each tab costs 150-300 MB)
//   dl:     found pictures downloaded at once (waiting on the internet costs almost nothing)
//   decode: found pictures opened at once (a big picture takes 50-100 MB for a moment)
//   pace:   fastest Keep searching pace allowed. Speed-ups (pick): since the photo checker got
//           about 3 times faster (4.16), a Normal computer may use Faster (and the speed ladder)
//           and a Light one Steady. The "computer busy" brake still slows them down.
const PP_HW_LIMITS = {
  Light:  { checks: 1, tabs: 1, dl: 3, decode: 1, pace: 'Steady', ram: 'up to 300 MB', fifty: 'about 45 minutes' },
  Normal: { checks: 2, tabs: 2, dl: 5, decode: 2, pace: 'Faster', ram: 'up to 600 MB', fifty: 'about 25 minutes' },
  Strong: { checks: 4, tabs: 3, dl: 8, decode: 3, pace: 'Faster', ram: 'up to 1 GB',   fifty: 'about 15 minutes' },
};
// The limits for this exact computer. A Strong computer with lots of cores and memory gets more
// photo checks (up to 6), and photo checks never go above "cores minus one", even if someone
// picks Strong by hand on a small computer, so one core is always left for the person's work.
function ppHwLimits(level, cores, memGB) {
  const L = { ...(PP_HW_LIMITS[level] || PP_HW_LIMITS.Normal) };
  if (level === 'Strong' && cores >= 12 && memGB >= 16) { L.checks = Math.min(6, Math.floor(cores / 2)); L.dl = L.checks + 4; L.ram = 'up to 1.5 GB'; L.fifty = 'about 10 minutes'; }
  L.checks = Math.max(1, Math.min(L.checks, cores - 1));
  L.decode = Math.min(L.decode, L.checks + 1);
  L.dl = Math.max(L.dl, L.checks + 1);
  return L;
}
// Which level PageProof picks by itself (2026-11-30, team PC checks; see TEAM-PCS.md).
// Browsers count processor THREADS, not cores: a 4-core laptop chip with 2 threads per core shows
// as 8. So 8 threads alone is a 4-core machine, which only counts as Strong with 16 GB or more of
// memory; with 12 or more threads (6 or more real cores) 12 GB is enough. When the browser can't
// tell the real memory size (Firefox: it never says more than 8 GB), the old rule is kept.
function ppHwAuto(cores, memGB, memKnown) {
  const strong = memKnown ? (cores >= 8 && memGB >= 16) || (cores >= 12 && memGB >= 12) : cores >= 8 && memGB >= 8;
  return strong ? 'Strong' : cores >= 4 && memGB >= 4 ? 'Normal' : 'Light';
}
// Little memory free right now (the team: a 12 GB laptop with only 2.5 GB free): the same
// features, just fewer search tabs and photo checks at once. Under 3 GB free = no more than a
// Normal computer does; under 1.5 GB free = no more than a Light one. Read again at every search.
function ppHwTrim(L, freeGB) {
  if (freeGB == null) return L;
  const cap = freeGB < 1.5 ? PP_HW_LIMITS.Light : freeGB < 3 ? PP_HW_LIMITS.Normal : null;
  if (!cap) return L;
  const T = { ...L };
  for (const k of ['checks', 'tabs', 'decode']) T[k] = Math.max(1, Math.min(T[k], cap[k]));
  T.dl = Math.max(T.checks + 1, Math.min(T.dl, cap.dl));
  if (cap === PP_HW_LIMITS.Light) T.pace = cap.pace;   // and photos a bit further apart
  T.ram = cap.ram; T.trim = freeGB < 1.5 ? 'very little memory free' : 'little memory free';
  return T;
}
async function ppHardware() {
  const api = globalThis.browser || globalThis.chrome;
  const nav = globalThis.navigator || {};
  let cores = nav.hardwareConcurrency || 4;
  let memGB = nav.deviceMemory || 0;          // the browser rounds this and stops at 8
  let freeGB = null, memKnown = false;
  try { if (api.system && api.system.cpu) cores = (await api.system.cpu.getInfo()).numOfProcessors || cores; } catch (e) { /* not allowed */ }
  try {
    if (api.system && api.system.memory) {
      const m = await api.system.memory.getInfo();
      memGB = Math.round(m.capacity / 1073741824); memKnown = memGB > 0;
      freeGB = Math.round(m.availableCapacity / 1073741824 * 10) / 10;
    }
  } catch (e) { /* not allowed */ }
  if (!memGB) memGB = 8;
  const ua = nav.userAgent || '';
  const system = /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : /CrOS/.test(ua) ? 'Chromebook' : 'Linux PC';
  const auto = ppHwAuto(cores, memGB, memKnown);
  let choice = 'auto';
  try { choice = ((await api.storage.local.get('ppHw')).ppHw || {}).choice || 'auto'; } catch (e) { /* default */ }
  const level = choice === 'auto' ? auto : choice;
  return { cores, memGB, freeGB, system, auto, choice, level, limits: ppHwTrim(ppHwLimits(level, cores, memGB), freeGB) };
}

// Is the computer busy right now? Call it about every 30 seconds with the same state object.
// Busy = less than 10% of the memory free, or a laptop on battery below 30% (not the processor:
// that counts PageProof's own work too). Returns the reason in plain words, or '' when the computer is fine.
// Keep searching waits while it is busy; a big search (the daily batch, a 100-photo search) slows
// down to one photo check and one search tab instead, so it still finishes.
// keep = asked by Keep searching (the team lead's rule: every PC keeps searching). A team laptop with 8 GB
// sits at about 13% free all day, so with 5 to 10% free Keep searching carries on, one photo
// check and one search tab at a time (the search page eases off by itself); it only waits when
// under 5% is free.
async function ppBusy(state, keep) {
  const api = globalThis.browser || globalThis.chrome;
  try {
    if (api.system && api.system.cpu) {
      const info = await api.system.cpu.getInfo();
      const t = info.processors.reduce((a, p) => ({ busy: a.busy + p.usage.user + p.usage.kernel, total: a.total + p.usage.total }), { busy: 0, total: 0 });
      if (state.cpu) {
        const use = (t.busy - state.cpu.busy) / Math.max(1, t.total - state.cpu.total);
        state.busyTicks = use > 0.8 ? (state.busyTicks || 0) + 1 : 0;
      }
      state.cpu = t;
      // Since 2026-11-24 the processor no longer slows searches down. It counts every program,
      // including the browser and PageProof's own photo checks, so a big search kept slowing
      // itself down. Only low memory and a low laptop battery do now. (The reading is kept for stats.)
    }
  } catch (e) { /* not allowed */ }
  try {
    if (api.system && api.system.memory) {
      const m = await api.system.memory.getInfo();
      if (m.availableCapacity / m.capacity < (keep ? 0.05 : 0.1)) return 'Almost all of the memory is in use';
    }
  } catch (e) { /* not allowed */ }
  try {
    if (globalThis.navigator && navigator.getBattery) {
      const b = await navigator.getBattery();
      if (!b.charging && b.level < 0.3) return 'The laptop is on battery below 30%';
    }
  } catch (e) { /* no battery info */ }
  return '';
}

// ---------- while you're using the computer (2026-11-30) ----------
// even a strong PC stuttered while searches ran. The browser can tell whether the mouse or
// keyboard was used in the last minute (the "idle" permission; nothing about what you type or
// click is read). Settings › Searching › "While I'm using my PC":
//   full   = searches run at full speed all the time (as before)
//   gentle = while you're at the PC: fewer photo checks at once, fewer downloads, no built-in
//            graphics, Keep searching's checks spread out; on a smaller PC also a longer gap
//            between photos. Full speed a minute after you step away. (the starting choice)
//   pause  = Keep searching waits while you're at the PC (a search you start yourself still runs,
//            gently). Only when someone picks it: by itself PageProof never stops searching.
// Every computer gets every feature : a smaller one only does the same work more slowly.
const PP_USE_MODES = ['full', 'gentle', 'pause'];
const PP_USE_IDLE = 60;   // seconds without mouse or keyboard = "away"
async function ppUseMode() {
  const api = globalThis.browser || globalThis.chrome;
  try { const m = (await api.storage.local.get('ppWhileUsing')).ppWhileUsing; return PP_USE_MODES.includes(m) ? m : 'gentle'; } catch (e) { return 'gentle'; }
}
async function ppUserActive() {
  const api = globalThis.browser || globalThis.chrome;
  try { if (api.idle && api.idle.queryState) return (await api.idle.queryState(PP_USE_IDLE)) === 'active'; } catch (e) { /* not allowed */ }
  return false;   // can't tell: treat as away (today's behaviour)
}
// { mode, active, gentle: work gently now, pause: Keep searching waits now }
async function ppGentle() {
  const [mode, active] = [await ppUseMode(), await ppUserActive()];
  return { mode, active, gentle: active && mode !== 'full', pause: active && mode === 'pause' };
}
// Calls fn() at once when you come back to the PC or step away (where the browser can tell).
function ppOnUseChange(fn) {
  const api = globalThis.browser || globalThis.chrome;
  try { if (api.idle && api.idle.onStateChanged) { api.idle.setDetectionInterval && api.idle.setDetectionInterval(PP_USE_IDLE); api.idle.onStateChanged.addListener(() => fn()); } } catch (e) { /* not allowed */ }
  try { api.storage.onChanged.addListener(ch => { if (ch.ppWhileUsing) fn(); }); } catch (e) { /* no storage events */ }
}
// What "gently" means on THIS computer (the team has weaker PCs too). A strong one (8 or
// more cores, and set to Strong) has room on the processor, so the graphics card is left to the screen and 2 checks
// run on the processor. A smaller one keeps the graphics card where it is quicker (moving the
// work to a small processor would make things worse) but runs 1 check at a time with a pause
// after each, as long as the check took, so the screen gets its turn.
function ppGentleLimits(cores, L, level) {
  const roomy = (cores || 4) >= 8 && (!level || level === 'Strong');
  return { roomy, checks: roomy ? Math.min(2, L.checks || 2) : 1, gpu: !roomy, rest: !roomy, dl: Math.min(4, L.dl || 4), decode: 1 };
}

// ---------- is the internet down? (2026-12-15) ----------
// Ben's internet went down for hours: PageProof only noticed Google Drive, so it kept sending
// photos to the search sites, every one "gave no answer", and all three sites were put to rest.
// Now Keep searching (and a big search) first asks: does the browser say it is offline, or do
// three small, well-known "am I online?" addresses all fail? Then it waits, says "Internet is
// down" and carries on by itself when it is back. Nothing about you or your photos is sent.
const PP_NET_HOSTS = ['https://www.gstatic.com/generate_204', 'https://cp.cloudflare.com/generate_204', 'https://www.bing.com/favicon.ico'];
let ppNetMemo = { at: 0, down: false };
let ppNetLook = null;   // a look going on now: others asking meanwhile wait for the same answer
async function ppNetTry(u) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 8000);
  try { await fetch(u, { method: 'HEAD', mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ac.signal }); return true; }
  catch (e) { return false; }
  finally { clearTimeout(t); }
}
// fresh = look now (after a site gave no answer); otherwise a look within the last 30 s is reused.
async function ppNetDown(fresh) {
  if (!fresh && Date.now() - ppNetMemo.at < 30000) return ppNetMemo.down;
  if (!fresh && ppNetLook) return ppNetLook;
  const look = ppNetLookNow(); ppNetLook = look;
  try { return await look; } finally { if (ppNetLook === look) ppNetLook = null; }
}
async function ppNetLookNow() {
  let down = !!(globalThis.navigator && navigator.onLine === false);
  if (!down) { down = true; for (const u of PP_NET_HOSTS) if (await ppNetTry(u)) { down = false; break; } }
  // Kept for Home, Health and the support details: since when it is down, and the last time it was.
  const api = globalThis.browser || globalThis.chrome;
  try {
    const o = (await api.storage.local.get('ppNet')).ppNet || {};
    if (!!o.down !== down) {
      await api.storage.local.set({ ppNet: down ? { down: true, since: Date.now(), lastDown: o.lastDown || null } : { down: false, back: Date.now(), lastDown: { since: o.since || 0, back: Date.now() } } });
      if (down && typeof PP_STATS !== 'undefined') PP_STATS.add('net.down');
    }
  } catch (e) { /* no storage here */ }
  ppNetMemo = { at: Date.now(), down };   // after the note, so nobody hears "back" while the note still says "down"
  return down;
}
