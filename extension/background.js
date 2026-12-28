// PageProof background script: runs the capture when you click the toolbar icon.
if (typeof PP_GUARD === 'undefined' && typeof importScripts === 'function') { try { importScripts('pp-guard.js'); } catch (e) { /* safety nets left out */ } }
if (typeof PP_DB === 'undefined' && typeof importScripts === 'function') importScripts('db.js');
// 4.8.2: the copy store, so the toolbar dot counts new copies the same way Copies found does.
if (typeof FC === 'undefined' && typeof importScripts === 'function') { try { importScripts('rs-store.js', 'social.js', 'fc-store.js'); } catch (e) { /* old count below */ } }
// 2026-12-02: the stats too, so a 429 or robot guard in your own tabs lands in the pause list.
if (typeof PP_STATS === 'undefined' && typeof importScripts === 'function') { try { importScripts('pp-stats.js'); } catch (e) { /* no stats here */ } }
if (typeof PP_PACE === 'undefined' && typeof importScripts === 'function') { try { importScripts('pp-pace.js'); } catch (e) { /* no site pace */ } }
if (typeof PP_PACE !== 'undefined') PP_PACE.watch();   // a 429 from Instagram (even in your own tabs) = PageProof rests it
if (typeof PP_TIKTOK === 'undefined' && typeof importScripts === 'function') { try { importScripts('tiktok.js'); } catch (e) { /* TikTok slide numbers left out */ } }
if (typeof PP_UPBAR === 'undefined' && typeof importScripts === 'function') { try { importScripts('pp-upbar.js'); } catch (e) { /* no update bar */ } }
if (typeof PP_POSTDATE === 'undefined' && typeof importScripts === 'function') { try { importScripts('postdate.js'); } catch (e) { /* post dates left out */ } }

const api = globalThis.browser || globalThis.chrome;
const MAX_PAGE_SHOTS = 60;     // stop after this many screens on very long pages
const MAX_SECTION_SHOTS = 40;  // per scrollable section
const SETTLE_MS = 350;         // wait for things to draw after each scroll
const MIN_GAP_MS = 600;        // browsers allow only ~2 screenshots per second

const sleep = ms => new Promise(r => setTimeout(r, ms));
let busy = false;
let stopRequested = false;
let lastShot = 0;

async function inPage(tabId, name, ...args) {
  const [res] = await api.scripting.executeScript({
    target: { tabId },
    func: (name, args) => window.__pageproof[name](...args),
    args: [name, args]
  });
  return res ? res.result : undefined;
}

// The progress card is hidden for every screenshot, then shown again.
let ovTab = null;
async function shoot(windowId, tabId) {
  if (tabId != null) await holdStill(tabId);
  const wait = lastShot + MIN_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  if (ovTab) await inPage(ovTab, 'ovHide').catch(() => {});
  lastShot = Date.now();
  try { return await api.tabs.captureVisibleTab(windowId, { format: 'png' }); }
  finally { if (ovTab && ovStep) inPage(ovTab, 'ovShow', ovStep[0], ovStep[1]).catch(() => {}); }
}
let ovStep = null;

// 4.15 ("messing with a tab working"): the browser can only photograph the tab on screen.
// If you switch to another tab (or minimise the window) mid-capture, PageProof waits for you to
// come back instead of photographing the wrong tab. If you scroll or drag the page, it waits for
// you to stop, puts the page back where it was, and takes that screen again.
let lastScroll = null;   // [kind, ...args] of the last scroll, so it can be done again
async function holdStill(tabId) {
  let told = false;
  const until = Date.now() + 10 * 60000;
  for (;;) {
    let t = null, w = null;
    try { t = await api.tabs.get(tabId); w = await api.windows.get(t.windowId); } catch (e) { throw new Error('The tab being captured was closed.'); }
    if (t.active && w.state !== 'minimized') break;
    if (stopRequested) return;
    if (Date.now() > until) { requestStop(); pausedNote = 'The capture waited 10 minutes for you to come back to its tab, then stopped.'; return; }
    if (!told) {
      told = true;
      api.action.setBadgeBackgroundColor({ color: '#B45309' }); api.action.setBadgeText({ text: 'WAIT' });
      inPage(tabId, 'ovNote', 'Paused: you went to another tab. It carries on when you come back here.').catch(() => {});
      try { api.notifications.create('ppCapPaused', { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: 'Capture paused', message: 'You switched away from the page being captured. Click here to go back and it carries on.', priority: 2 }); } catch (e) { /* no notifications */ }
      pausedTab = tabId; pausedNote = pausedNote || 'You switched tabs during this capture, so PageProof paused until you came back.';
    }
    await sleep(500);
  }
  if (told) {
    try { api.notifications.clear('ppCapPaused'); } catch (e) { /* none */ }
    await sleep(700);   // let the page draw again
    if (lastScroll) { await inPage(tabId, ...lastScroll).catch(() => {}); await sleep(SETTLE_MS); }
  }
  // Someone scrolled or clicked: wait until they have stopped, then put the page back.
  const before = await inPage(tabId, 'touchedAt').catch(() => 0);
  if (before && before > shotSince) {
    for (let i = 0; i < 20; i++) { await sleep(400); const t2 = await inPage(tabId, 'touchedAt').catch(() => 0); if (Date.now() - t2 > 900) break; }
    if (lastScroll) { await inPage(tabId, ...lastScroll).catch(() => {}); await sleep(SETTLE_MS); }
    touchedNote = true;
  }
  shotSince = Date.now();
}
let shotSince = 0, pausedNote = '', pausedTab = null, touchedNote = false;
try { api.notifications.onClicked.addListener(async id => { if (id !== 'ppCapPaused' || pausedTab == null) return; try { const t = await api.tabs.get(pausedTab); await api.tabs.update(t.id, { active: true }); await api.windows.update(t.windowId, { focused: true, state: 'normal' }); } catch (e) { /* closed */ } }); } catch (e) { /* none */ }

function progress(text) {
  if (stopRequested) return;
  api.action.setBadgeBackgroundColor({ color: '#2563eb' });
  api.action.setBadgeText({ text });
}

// Ask the website's server for the page again, to record the server's own
// details (address, clock, response headers) and the page source exactly as sent.
async function serverCheck(url) {
  const out = { requestedAt: new Date().toISOString() };
  let ip = null;
  const onDone = d => { if (d.tabId === -1 && d.ip) ip = d.ip; };
  try { api.webRequest.onCompleted.addListener(onDone, { urls: ['<all_urls>'] }); } catch (e) { /* not available */ }
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    const res = await fetch(url, { credentials: 'include', cache: 'no-store', redirect: 'follow', signal: ctl.signal });
    clearTimeout(timer);
    out.status = res.status + ' ' + res.statusText;
    out.finalUrl = res.url;
    out.headers = [...res.headers.entries()];
    const buf = new Uint8Array(await res.arrayBuffer());
    out.source = buf.length <= 30e6 ? buf : null;
    out.sourceBytes = buf.length;
  } catch (e) {
    out.error = String((e && e.message) || e);
  } finally {
    await sleep(200);
    try { api.webRequest.onCompleted.removeListener(onDone); } catch (e) { /* ignore */ }
  }
  out.ip = ip;
  return out;
}

async function addLog(entry) {
  await PP_LOG(log => { log.push(entry); });
}

// Every date the page holds for its own post (postdate.js), as one answer. null when none.
async function postDateIn(tabId) {
  if (typeof PP_POSTDATE === 'undefined') return null;
  await api.scripting.executeScript({ target: { tabId }, files: ['postdate.js'] });
  const [r] = await api.scripting.executeScript({ target: { tabId }, func: () => globalThis.PP_POSTDATE ? PP_POSTDATE.readHere() : null });
  const got = r && r.result;
  const res = got ? PP_POSTDATE.combine(got.found) : null;
  return res ? { ms: res.ms, day: res.day, from: res.from, how: res.how, ways: res.ways, disagree: res.disagree, sources: res.sources, site: (res.sources.find(x => x.site) || {}).site || '' } : null;
}

// quick (4.100+): the pop-up's Quick PDF. Same screens, banner and scroll boxes, but only a plain PDF
// is made: no evidence pack, fingerprints, timestamps, server check or capture log line.
async function capture(tab, auto, src, quick) {
  const tabId = tab.id, began = Date.now();
  const windowId = tab.windowId;
  await api.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  // 4.14: close cookie notices and sign-up boxes that cover the page, with the site's own buttons.
  // Settings › Capture can turn this off. What was pressed goes in the capture log.
  let popups = [];
  try {
    const { ppPopups } = await api.storage.local.get('ppPopups');
    if (ppPopups !== false) {
      popups = (await inPage(tabId, 'closePopups')) || [];
      if (popups.length) {
        await sleep(700);
        // A site may reload after "Accept": put the helpers back if they are gone.
        await api.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
        try { popups = popups.concat((await inPage(tabId, 'closePopups')) || []); } catch (e) { /* keep the first ones */ }
        await sleep(300);
      }
    }
  } catch (e) { /* capture as it is */ }
  // Open shortened post descriptions, and give the site's opening animation time to finish.
  let expanded = await inPage(tabId, 'expandMore');
  if (expanded) await sleep(1500);
  // 4.136: Facebook posts: open hidden replies and "See more" on comments, a few rounds, since
  // each opened reply list can bring its own "View more replies".
  let opened = 0;
  for (let round = 0; round < 5; round++) {
    const k = await inPage(tabId, 'expandComments').catch(() => 0);
    if (!k) break;
    opened += k;
    await sleep(1500);
  }
  const lifted = await inPage(tabId, 'unclamp');
  if (lifted) { expanded += lifted; await sleep(400); }
  const info = await inPage(tabId, 'prepare', true);
  ovTab = tabId; ovStep = null;
  shotSince = Date.now(); pausedNote = ''; pausedTab = null; touchedNote = false; lastScroll = null;
  await inPage(tabId, 'guardOn').catch(() => {});

  const record = {
    id: 'cap-' + Date.now(),
    captureId: quick ? '' : 'PP-' + [...crypto.getRandomValues(new Uint8Array(6))].map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join(''),
    url: info.url,
    title: info.title,
    time: new Date().toISOString(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    viewHeight: info.viewHeight,
    userAgent: info.userAgent,
    version: api.runtime.getManifest().version,
    viewWidth: info.viewWidth,
    innerWidth: info.innerWidth,
    html: info.html,
    main: { width: info.viewWidth, height: 0, tiles: [], background: info.background },
    sections: [],
    notes: [],
    blocked: info.blocked || null,
    ...(quick ? { quick: true } : {})
  };

  // 4.94 : when the post went up, read from the page itself (Facebook and LinkedIn hide it).
  try { record.postDate = await postDateIn(tabId); } catch (e) { /* no date */ }
  // A note only for a date the site hides (read from the post number or the site's own data); an
  // ordinary article date is on the banner and in the capture record without a note.
  if (record.postDate && record.postDate.ms && /^(link|data|video)$/.test(record.postDate.from)) record.notes.push('Posted ' + PP_POSTDATE.long(record.postDate.ms, record.postDate.day) + '. The site does not show this date on the post: PageProof read it from ' + record.postDate.how + (record.postDate.ways > 1 ? ', and ' + (record.postDate.ways - 1) + ' more source' + (record.postDate.ways > 2 ? 's agree.' : ' agrees.') : '.'));
  else if (record.postDate && record.postDate.disagree) record.notes.push('The page holds post dates more than a day apart, so none is shown on the banner: ' + record.postDate.sources.map(x => PP_POSTDATE.long(x.ms, x.day) + ' (' + x.how + ')').join('; ') + '.');
  if (popups.length) record.notes.push('Before the first screen, PageProof closed ' + (popups.length === 1 ? 'a pop-up' : popups.length + ' pop-ups') + ' covering the page, using the site\'s own buttons: ' + popups.join('; ') + '. Nothing else on the page was changed.');
  if (expanded) record.notes.push('PageProof clicked "more" to show the full post description.');
  if (opened) record.notes.push('PageProof pressed Facebook\'s own "View replies", "View more comments" and "See more" buttons (' + opened + ' in all) so every comment shows in full.');
  if (info.locked) record.notes.push('A pop-up window was open and the site had locked the page behind it so it could not be scrolled, so the capture shows the screen as it was, with any scroll box inside the pop-up written out as a numbered section below.');
  if (info.single) record.notes.push('This page shows one post per screen (like Instagram Reels), so only the post on screen was captured, not the ones after it.');

  // TikTok photo posts (slideshows): only the slide on screen is in the screenshots, so every
  // slide's picture link is listed too (post-pictures.txt in the pack; the files are in images/).
  if (typeof PP_TIKTOK !== 'undefined' && PP_TIKTOK.isPhotoPost(info.url)) {
    try {
      const [r] = await api.scripting.executeScript({ target: { tabId }, func: PP_TIKTOK.readSlides });
      const got = r && r.result;
      if (got && got.slides.length) {
        record.slides = got;
        record.notes.push('This is a TikTok photo post with ' + got.of + ' picture' + (got.of > 1 ? 's' : '') + (got.on ? '; picture ' + got.on + ' was on screen' : '') + '. Each picture\'s link is listed in post-pictures.txt.');
      }
    } catch (e) { /* slides not listed */ }
  }
  const server = quick ? Promise.resolve(null) : serverCheck(info.url);

  try {
    // 1) The main page, one screen at a time, starting from the very top.
    let y = 0, prevNext = -1, ovOf = 0;
    for (let i = 0; i < MAX_PAGE_SHOTS; i++) {
      progress(String(i + 1));
      ovStep = ['Screen ' + (i + 1) + (ovOf ? ' of ' + Math.max(i + 1, ovOf) : ''), 1];
      lastScroll = ['scrollPage', y];
      const at = await inPage(tabId, 'scrollPage', y);
      if (at && at.total && at.crop && at.crop.h) { ovOf = Math.min(MAX_PAGE_SHOTS, Math.ceil(at.total / at.crop.h)); ovStep = ['Screen ' + (i + 1) + ' of ' + Math.max(i + 1, ovOf), 1]; }
      await sleep(i === 0 ? SETTLE_MS * 2 : SETTLE_MS);
      // Some sites (like Google) only make their top bar "stick" after you scroll, so check again before every later screen.
      if (i > 0) await inPage(tabId, 'hideFixed');
      await inPage(tabId, 'settle').catch(() => {});   // 4.17: pictures on screen loaded, slide-ins finished
      const shot = await shoot(windowId, tabId);
      record.main.tiles.push({ src: shot, crop: at.crop, destX: at.crop.x, destY: at.destY });
      record.main.height = Math.max(record.main.height, at.total, at.destY + at.crop.h);
      if (i === 0) await inPage(tabId, 'hideFixed');
      if (at.grew && !record.notes.some(n => n.includes('kept loading'))) record.notes.push('This page kept loading more content as it scrolled (endless scrolling), so the capture stopped where the page ended when you clicked.');
      if (stopRequested || at.next <= prevNext) break;
      if (at.done && !(await inPage(tabId, 'moreBelow', at.destY + at.crop.h).catch(() => false))) break;
      prevNext = at.next;
      y = at.next;
      if (i === MAX_PAGE_SHOTS - 1) record.notes.push('This page was very long, so the capture stops after ' + MAX_PAGE_SHOTS + ' screens.');
    }
    await sleep(400);
    if (!record.notes.some(n => n.includes('kept loading')) && await inPage(tabId, 'grewNow')) record.notes.push('This page kept loading more content as it scrolled (endless scrolling), so the capture stopped where the page ended when you clicked.');
    record.main.height = Math.min(record.main.height, Math.max(...record.main.tiles.map(t => t.destY + t.crop.h)));
    // 2026-12-10 (pick 10): pictures on the page that never loaded, for the capture's self-check.
    record.pics = await inPage(tabId, 'picsState').catch(() => null);

    // 2) Extra sections: scroll boxes and dropdown lists.
    await inPage(tabId, 'removeBadges');
    for (const s of info.sections) {
      if (stopRequested) break;
      progress('S' + s.n);
      ovStep = ['Box ' + s.n + ' of ' + info.sections.length, 2];
      const sec = { n: s.n, kind: s.kind, label: s.label, axes: s.axes, width: 0, height: 0, tiles: [] };
      const add = (shot, at, x, y) => {
        sec.tiles.push({ src: shot, crop: at.crop, destX: x, destY: y });
        sec.width = Math.max(sec.width, x + at.crop.w);
        sec.height = Math.max(sec.height, y + at.crop.h);
      };

      if (s.kind === 'select') {
        sec.options = s.options;
        record.sections.push(sec);
        continue;
      }

      if (s.kind === 'scroll') {
        // Scroll down row by row, and across each row for sideways boxes.
        let top = 0, shots = 0;
        rows: for (;;) {
          let left = 0, at = null;
          for (;;) {
            if (stopRequested || shots++ >= MAX_SECTION_SHOTS) break rows;
            lastScroll = ['scrollSection', s.n, left, top, false];
            at = await inPage(tabId, 'scrollSection', s.n, left, top, shots === 1);
            if (!at) break rows;
            await sleep(SETTLE_MS);
            await inPage(tabId, 'settle').catch(() => {});
            add(await shoot(windowId, tabId), at, at.contentX, at.contentY);
            if (at.scrollLeft >= at.maxX - 1) break;
            left = at.scrollLeft + at.crop.w;
          }
          if (at.scrollTop >= at.maxY - 1) break;
          top = at.scrollTop + at.crop.h;
        }
      }

      if (sec.tiles.length) record.sections.push(sec);
    }
    if (pausedNote) record.notes.push(pausedNote);
    if (touchedNote) record.notes.push('The page was scrolled or clicked during the capture, so PageProof waited, put the page back and took that screen again.');
    if (stopRequested && !/waited 10 minutes/.test(pausedNote)) record.notes.push('You stopped this capture early, so it holds only what was captured up to that point.');
  } finally {
    ovTab = null; ovStep = null;
    await inPage(tabId, 'restore').catch(() => {});
  }

  record.server = await server;
  await PP_DB.put(record);
  // The log line also keeps a few small counts for Evidence › Overview (where the capture was
  // started, how long it took, how long the page was). They live in the log only: nothing here
  // goes into the capture or the evidence pack.
  if (!quick) await addLog({ id: record.id, captureId: record.captureId, time: record.time, url: record.url, title: record.title,
    src: src || 'link', ms: Date.now() - began, screens: record.main.tiles.length, boxes: record.sections.length, popups: popups.length,
    ...(stopRequested ? { stopped: 1 } : {}), ...(record.postDate && record.postDate.ms ? { posted: record.postDate.ms, postedFrom: record.postDate.from } : {}), ...(record.notes.some(n => n.includes('kept loading')) ? { endless: 1 } : {}) });
  const q = new URLSearchParams({ id: record.id, ...(auto || {}), ...(quick ? { quick: '1' } : {}) });
  await api.tabs.create({ url: api.runtime.getURL('viewer.html?' + q), index: tab.index + 1, windowId: tab.windowId, active: !auto });
  return record.id;
}

function requestStop() {
  // Stopping a capture keeps what was captured so far.
  stopRequested = true;
  api.action.setBadgeBackgroundColor({ color: '#e11d48' });
  api.action.setBadgeText({ text: 'STOP' });
}

async function startCapture(tab, src, quick) {
  if (busy) return requestStop();
  busy = true;
  stopRequested = false;
  try {
    await capture(tab, undefined, src, quick);
  } catch (err) {
    const msg = String((err && err.message) || err);
    await api.tabs.create({ url: api.runtime.getURL('viewer.html?error=' + encodeURIComponent(msg)) });
  } finally {
    busy = false;
    stopRequested = false;
    api.action.setBadgeText({ text: '' });
    newBadge();
  }
}

// The keyboard shortcut (Alt+Shift+P) captures straight away, without the menu.
try {
  api.commands.onCommand.addListener(async cmd => {
    if (cmd !== 'capture-page') return;
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (tab) startCapture(tab, 'key');
  });
} catch (e) { /* no shortcuts */ }

// ---------- Image Inspector ----------
// Save the picture list and open the Inspector page next to the website's tab.
async function openInspector(rec, tab) {
  const id = 'insp-' + Date.now();
  await PP_DB.put({ id, time: new Date().toISOString(), ...rec });
  const keys = (await PP_DB.keys()).filter(k => String(k).startsWith('insp-')).sort();
  for (const k of keys.slice(0, -20)) await PP_DB.del(k);
  const opts = { url: api.runtime.getURL('inspect.html?id=' + id) };
  if (tab) { opts.index = tab.index + 1; opts.windowId = tab.windowId; }
  await api.tabs.create(opts);
}

async function inPicker(tabId, fn) {
  await api.scripting.executeScript({ target: { tabId }, files: ['picker.js'] });
  const [res] = await api.scripting.executeScript({ target: { tabId }, func: fn });
  return res ? res.result : undefined;
}

// Messages from the icon menu and the picture picker.
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || sender.id !== api.runtime.id) return false;
  const jobs = {
    status: async () => ({ busy }),
    stop: async () => { if (busy) requestStop(); return { ok: true }; },
    captureTab: async () => { startCapture(await api.tabs.get(msg.tabId), msg.src === 'app' ? 'app' : 'popup', !!msg.quick); return { ok: true }; },
    pick: async () => { await inPicker(msg.tabId, () => window.__ppPick.start()); return { ok: true }; },
    inspectAll: async () => {
      const tab = await api.tabs.get(msg.tabId);
      const found = await inPicker(msg.tabId, () => window.__ppPick.all());
      await openInspector({ mode: 'all', ...found }, tab);
      return { ok: true };
    },
    rcMenu: async () => { showHiddenPictureItems(!!msg.pic); return { ok: true }; },
    showDownload: async () => { try { await api.downloads.show(msg.id); } catch (e) { /* file moved */ } return { ok: true }; },
    inspect: async () => { await openInspector({ mode: 'one', page: msg.page, title: msg.title, items: msg.items }, sender.tab); return { ok: true }; },
    vidFrame: async () => saveVideoFrame(msg, sender.tab),
    vidSearch: async () => {
      // Opens New search with the saved frame already added (app.js hands it over).
      const rec = await PP_DB.get(String(msg.id || ''));
      if (!rec) return { ok: false };
      const opts = { url: api.runtime.getURL('app.html#search?frame=' + encodeURIComponent(rec.id)) };
      if (sender.tab) { opts.index = sender.tab.index + 1; opts.windowId = sender.tab.windowId; }
      await api.tabs.create(opts);
      return { ok: true };
    }
  };
  const job = jobs[msg.type];
  if (!job) return false;
  job().catch(err => ({ ok: false, error: String((err && err.message) || err) })).then(sendResponse);
  return true;
});

// Right-click the PageProof icon for its other pages.
// 4.5.1 : every item starts with a small symbol so it is easy to tell apart at a glance
// (Chrome and Edge do not allow a real icon on each menu item).
const MENU = { openApp: ['🏠 Open full PageProof', 'app.html#home'], found: ['🖼️ Copies found', 'app.html#found'], keep: ['🔄 Keep searching', 'app.html#keep'], library: ['📚 Evidence library', 'app.html#library'], verify: ['✅ Verify a pack', 'app.html#verify'] };
// Right-click on a website: the browser groups these under its own "PageProof" entry.
// Picture choices show only when there is a picture under the mouse:
//  - a normal picture: the browser knows ("image"), so the first set shows by itself;
//  - a picture hidden under a see-through cover (Instagram): rclick.js spots it the moment you
//    right-click and asks for the second set ("h_" ids) to be shown.
const NOT_IMG = ['page', 'selection', 'link', 'video', 'audio', 'frame', 'editable'];
const PIC_ITEMS = [['inspectImage', '🔬 Inspect this photo'], ['reverse', '🔍 Find copies of it'], ['jpgImage', '💾 Save biggest copy…'], ['openImage', '↗️ Open biggest copy in a tab'], ['linkImage', '🔗 Copy picture link']];
const REV_ITEMS = [['revGoogle', '🟢 Google Lens'], ['revYandex', '🔴 Yandex'], ['revBing', '🔵 Bing'], ['revAll', '🌐 All three']];
// Video controls: your sound and speed are remembered only until the browser is closed.
try { api.runtime.onStartup.addListener(() => { api.storage.local.remove('ppVidMem').catch(() => {}); }); } catch (e) { /* no startup event */ }
api.runtime.onInstalled.addListener(() => {
  try { api.storage.local.remove('bnPending'); } catch (e) { /* 4.53: Breaking News saver removed */ }
  try {
    api.contextMenus.removeAll(() => {
      for (const [id, [title]] of Object.entries(MENU)) api.contextMenus.create({ id, title, contexts: ['action'] });
      for (const [pre, contexts, visible] of [['', ['image'], true], ['h_', NOT_IMG, false]]) {
        for (const [id, title] of PIC_ITEMS) api.contextMenus.create({ id: pre + id, title, contexts, visible });
        for (const [id, title] of REV_ITEMS) api.contextMenus.create({ id: pre + id, parentId: pre + 'reverse', title, contexts });
        api.contextMenus.create({ id: pre + 'webSep', type: 'separator', contexts, visible });
      }
      api.contextMenus.create({ id: 'savePage', title: '📸 Capture this page', contexts: ['page', 'selection', 'video', 'audio', 'frame', 'editable', 'image'] });
      api.contextMenus.create({ id: 'saveLink', title: '🔗 Capture the linked page', contexts: ['link'] });
    });
  } catch (e) { /* menus not available */ }
});

function showHiddenPictureItems(show) {
  for (const id of ['inspectImage', 'reverse', 'jpgImage', 'openImage', 'linkImage', 'webSep']) {
    try { api.contextMenus.update('h_' + id, { visible: show }, () => void api.runtime.lastError); } catch (e) { /* old browser */ }
  }
  try { api.contextMenus.refresh && api.contextMenus.refresh(); } catch (e) { /* Chrome has no refresh */ }
}

// Run a small job inside the frame that was right-clicked.
async function inFrame(tab, frameId, files, func, args = []) {
  const target = { tabId: tab.id, frameIds: [frameId || 0] };
  if (files) await api.scripting.executeScript({ target, files });
  if (!func) return undefined;
  const [r] = await api.scripting.executeScript({ target, func, args });
  return r ? r.result : undefined;
}
const note = (tab, frameId, o) => inFrame(tab, 0, ['rclick.js'], o2 => window.__ppRC.toast(o2), [o]).catch(() => {});

// Which picture was right-clicked? Either the browser tells us (a normal picture), or we look
// under the spot that was clicked (pictures hidden under a see-through cover, like Instagram).
async function rightClickedPicture(info, tab) {
  const frameId = info.frameId || 0;
  if (info.mediaType === 'image' && info.srcUrl) {
    let src = info.srcUrl;
    if (src.startsWith('blob:')) {
      try {
        const r = await inFrame(tab, frameId, null, async u => {
          const b = await (await fetch(u)).blob();
          return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
        }, [src]);
        if (r) src = r;
      } catch (e) { /* keep the blob address */ }
    }
    let item = { src };
    if (!src.startsWith('data:')) {
      try {
        const r = await inFrame(tab, frameId, ['picker.js'], u => window.__ppPick.bestFor(u), [src]);
        if (r) item = { ...r, src };
      } catch (e) { /* use the address as it is */ }
    }
    item.others = await inFrame(tab, frameId, ['picker.js'], (a, b) => window.__ppPick.variants([a, b].filter(Boolean)), [item.src, item.best || '']).catch(() => []) || [];
    return { item };
  }
  try {
    return await inFrame(tab, frameId, ['rclick.js', 'picker.js'], async () => {
      const p = window.__ppRC.point();
      if (!p) return { error: 'nopoint' };
      const item = await window.__ppPick.under(p.x, p.y);
      if (item) item.others = window.__ppPick.variants([item.src, item.best].filter(Boolean));
      return item ? { item } : { error: 'none' };
    }) || { error: 'none' };
  } catch (e) {
    return { error: 'blocked' };
  }
}

const NO_PICTURE = {
  none: ['No picture found here', 'Right-click right on top of the picture and try again.'],
  nopoint: ['Please reload this page once', 'PageProof was just installed or updated, so it missed your right-click. Reload the page (F5), then right-click the picture again.'],
  blocked: ['PageProof can\'t reach this page', 'Browsers don\'t let extensions work on some pages (like the Chrome Web Store or the browser\'s own pages).']
};

// Get a picture's file. The extension can usually download it directly; if the website refuses,
// ask the page itself (it is already allowed to see its own pictures).
async function pictureFile(url, tab, frameId) {
  try {
    const r = await fetch(url, { credentials: 'include' });
    if (r.ok) { const b = await r.blob(); if (b.size) return b; }
  } catch (e) { /* try from the page */ }
  const dataUrl = await inFrame(tab, frameId, null, async u => {
    try {
      const b = await (await fetch(u)).blob();
      return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
    } catch (e) { return ''; }
  }, [url]).catch(() => '');
  if (!dataUrl) throw new Error('The website would not let PageProof download this picture.');
  return await (await fetch(dataUrl)).blob();
}

// The same picture is often on the page in several sizes. Download each one and keep the biggest.
// Download with a time limit, so one slow copy can't hold everything up.
async function quickFetch(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { credentials: 'include', signal: ctl.signal });
    if (!r.ok) throw new Error('no');
    return await r.blob();
  } finally { clearTimeout(t); }
}

async function largest(item, tab, frameId) {
  const first = [item.best, item.src].filter(Boolean);
  const urls = [...new Set([...first, ...(item.others || [])])].slice(0, 12);
  // Fetch all the copies at the same time.
  const got = await Promise.all(urls.map(async url => {
    const mine = first.includes(url);
    try {
      let blob;
      if (mine) {
        try { blob = await quickFetch(url, 8000); } catch (e) { blob = await pictureFile(url, tab, frameId); }
      } else blob = await quickFetch(url, 5000);
      const bmp = await createImageBitmap(blob);
      return { url, blob, bmp, mine, area: bmp.width * bmp.height, ratio: bmp.width / bmp.height };
    } catch (e) { return null; } // not a picture, too slow, or blocked: skip it
  }));
  const ok = got.filter(Boolean);
  const ref = ok.find(g => g.mine);
  // Only count other copies with the same shape, so a different picture with a similar name is never picked.
  const fits = ok.filter(g => g.mine || (ref && Math.abs(g.ratio - ref.ratio) / ref.ratio <= 0.03));
  let win = null;
  for (const g of fits) if (!win || g.area > win.area || (g.area === win.area && g.blob.size > win.blob.size)) win = g;
  for (const g of ok) if (g !== win && g.bmp.close) g.bmp.close();
  if (win) win.tried = fits.length;
  return win;
}

const blobToDataUrl = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });

// ---------- Right-click › Find copies of it ----------
// 2026-12-28 (Ben: Google Lens worked once, then "No image at the URL" for the same picture): the
// search site used to get only the picture's web address and had to download it itself, which
// fails now and then. Now it gets the picture itself, through its own upload box (rsearch.js,
// rightClickSearch). The address is only used when PageProof could not download the picture, or
// when the upload box does not work. The picture waits in session storage under its tab's number,
// so it survives the background going to sleep (a slow page, or a robot check you have to tick).
const PIC_SEARCH = {
  google: { start: 'https://www.google.com/imghp?hl=en', byUrl: 'https://lens.google.com/uploadbyurl?url=' },
  yandex: { start: 'https://yandex.com/images/search?rpt=imageview', byUrl: 'https://yandex.com/images/search?rpt=imageview&url=' },
  bing: { start: 'https://www.bing.com/images', byUrl: 'https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:' }
};
// A copy the search sites accept: a small enough JPG or PNG goes as it is, anything else (WebP,
// AVIF, a very big file) is redrawn as a JPG. Session storage is small, hence the limit.
async function searchCopy({ blob, bmp }) {
  const MAX = 1200000;
  if (/^image\/(jpeg|png)$/.test(blob.type) && blob.size <= MAX) return blobToDataUrl(blob);
  let out = null;
  for (const side of [2000, 1400, 1000]) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k))), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    out = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    if (out.size <= MAX) break;
  }
  return blobToDataUrl(out);
}
async function openPictureSearch(engine, pic, url, tab) {
  const site = PIC_SEARCH[engine], byUrl = url ? site.byUrl + encodeURIComponent(url) : '';
  const upload = !!(pic && api.storage.session);
  const t = await api.tabs.create({ url: upload || !byUrl ? site.start : byUrl, index: tab.index + 1, windowId: tab.windowId, openerTabId: tab.id });
  if (!upload) return;
  // A plain name: the search sites never see the picture's real file name.
  try { await api.storage.session.set({ ['rcPic:' + t.id]: { engine, pic: { dataUrl: pic, name: 'photo.jpg' }, byUrl } }); }
  catch (e) { if (byUrl) await api.tabs.update(t.id, { url: byUrl }); }
}
// The search tab asks for its picture. It gets it once.
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'rcHello' || !sender.tab || sender.id !== api.runtime.id) return false;
  if (!api.storage.session) return false;
  const k = 'rcPic:' + sender.tab.id;
  api.storage.session.get(k).then(async r => {
    const job = r[k] && r[k].engine === msg.engine ? r[k] : null;
    if (job) await api.storage.session.remove(k);
    sendResponse(job);
  }).catch(() => sendResponse(null));
  return true;
});
api.tabs.onRemoved.addListener(id => { if (api.storage.session) api.storage.session.remove('rcPic:' + id).catch(() => {}); });

// A short, safe file name: website_picturename.jpg
function jpgName(url, page) {
  let host = '', base = '';
  try { host = new URL(page).hostname.replace(/^www\./, ''); } catch (e) { /* none */ }
  try {
    const u = new URL(url);
    if (u.protocol === 'http:' || u.protocol === 'https:') base = decodeURIComponent(u.pathname.split('/').pop() || '');
  } catch (e) { /* none */ }
  base = base.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^\w\-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '_');
  return ((host || 'picture') + '_' + (base || 'picture-' + stamp)).replace(/[^\w.\-]+/g, '_') + '.jpg';
}

// Wait (up to 10 minutes, while you choose a name) until the download finishes or is cancelled.
function waitForDownload(id) {
  return new Promise(resolve => {
    let over = false;
    const finish = async () => {
      if (over) return;
      const [d] = await api.downloads.search({ id });
      if (!d || d.state === 'complete' || d.state === 'interrupted') { over = true; api.downloads.onChanged.removeListener(onCh); clearTimeout(t); resolve(d || null); }
    };
    const onCh = ch => { if (ch.id === id && ch.state) finish(); };
    const t = setTimeout(() => { over = true; api.downloads.onChanged.removeListener(onCh); resolve(null); }, 600000);
    api.downloads.onChanged.addListener(onCh);
    finish();
  });
}

async function saveAsJpg(item, info, tab, big) {
  const frameId = info.frameId || 0;
  if (!big) throw new Error('The website would not let PageProof download this picture.');
  const { url, blob, bmp } = big;
  const { width: w, height: h } = bmp;
  const was = (blob.type.split('/')[1] || 'picture').replace('jpeg', 'jpg').replace('svg+xml', 'svg').toUpperCase();
  let jpg = blob;
  if (blob.type !== 'image/jpeg') {
    // See-through parts become white, like a printed page.
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0);
    jpg = await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  }
  // A small preview for the note in the corner.
  const tw = 128, th = Math.max(1, Math.round(h * tw / w));
  const tc = new OffscreenCanvas(tw, th), tg = tc.getContext('2d');
  tg.fillStyle = '#fff'; tg.fillRect(0, 0, tw, th); tg.drawImage(bmp, 0, 0, tw, th);
  const thumb = await blobToDataUrl(await tc.convertToBlob({ type: 'image/jpeg', quality: 0.7 }));
  bmp.close && bmp.close();

  const filename = jpgName(url, info.pageUrl || tab.url);
  const href = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(jpg) : await blobToDataUrl(jpg);
  // The Save As window opens so you can pick the folder and rename the file.
  let id;
  try { id = await api.downloads.download({ url: href, filename, conflictAction: 'uniquify', saveAs: true }); } catch (e) { return; /* you pressed Cancel */ }
  if (href.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(href), 600000);
  const done = await waitForDownload(id);
  if (!done || done.state !== 'complete') return; // cancelled in the Save As window
  const savedAs = (done.filename || filename).split(/[\\/]/).pop();
  const kb = jpg.size >= 1048576 ? (jpg.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(jpg.size / 1024)) + ' KB';
  note(tab, frameId, {
    kind: 'ok', title: '✓ Saved as JPG', thumb,
    lines: [savedAs, `${w} × ${h} · ${kb}` + (big.tried > 1 ? ` · biggest of ${big.tried} copies on the page` : ''), blob.type === 'image/jpeg' ? 'It was already a JPG, so it was saved untouched.' : `Turned from ${was} into JPG.`],
    links: [{ label: 'Show in folder', msg: { type: 'showDownload', id } },
      { label: 'Inspect it', msg: { type: 'inspect', page: info.pageUrl || tab.url, title: tab.title, items: [item] } }]
  });
}

try {
  api.contextMenus.onClicked.addListener(async (info, tab) => {
    const id = String(info.menuItemId).replace(/^h_/, '');
    if (id === 'savePage') {
      if (!tab) return;
      if (busy) return note(tab, 0, { kind: 'bad', title: 'A capture is already running', lines: ['Wait for it to finish, or click the PageProof icon to stop it.'] });
      return startCapture(tab, 'menu');
    }
    if (id === 'saveLink') {
      if (/^https?:\/\//i.test(info.linkUrl || '')) captureUrl(info.linkUrl, tab, 'menu');
      return;
    }
    if (['inspectImage', 'jpgImage', 'openImage', 'linkImage', 'revGoogle', 'revYandex', 'revBing', 'revAll'].includes(id)) {
      if (!tab) return;
      const found = await rightClickedPicture(info, tab);
      if (!found.item) {
        const [t, l] = NO_PICTURE[found.error] || NO_PICTURE.none;
        return note(tab, info.frameId, { kind: 'bad', title: t, lines: [l] });
      }
      const item = found.item;
      // TikTok photo posts (slideshows): which slide this is, from the post's own slider.
      if (typeof PP_TIKTOK !== 'undefined' && PP_TIKTOK.isPhotoPost(info.pageUrl || tab.url || '')) {
        try {
          const got = await inFrame(tab, 0, null, PP_TIKTOK.readSlides);
          const key = u => String(u || '').split('?')[0];
          const s = got && got.slides.find(x => key(x.url) === key(item.src) || key(x.url) === key(item.best));
          if (s) { item.slide = { n: s.n, of: got.of }; if (!/^https?:/.test(item.best || '')) item.best = s.url; }
        } catch (e) { /* no slide number */ }
      }
      if (id === 'linkImage') return pictureLink(item, tab, info);
      // Show a note if finding the biggest copy takes more than a moment.
      const wait = setTimeout(() => note(tab, 0, { kind: 'ok', title: '⏳ Finding the biggest copy of this picture...', lines: ['This takes a few seconds on busy pages.'] }), 500);
      const big = await largest(item, tab, info.frameId || 0);
      clearTimeout(wait);
      if (id !== 'jpgImage') inFrame(tab, 0, null, () => window.__ppRC && window.__ppRC.hide()).catch(() => {});
      if (big && !big.url.startsWith('data:') && big.url !== item.src) item.best = big.url;
      delete item.others;
      const pic = big && id.startsWith('rev') ? await searchCopy(big).catch(() => null) : null;
      if (big && id !== 'jpgImage' && big.bmp.close) big.bmp.close();
      if (id === 'inspectImage') return openInspector({ mode: 'one', page: info.pageUrl, title: tab.title, items: [item] }, tab);
      if (id === 'openImage') {
        const url = item.best || item.src;
        if (url.startsWith('blob:')) return openInspector({ mode: 'one', page: info.pageUrl, title: tab.title, items: [item] }, tab);
        return api.tabs.create({ url, index: tab.index + 1, windowId: tab.windowId, openerTabId: tab.id });
      }
      if (id.startsWith('rev')) {
        const url = [item.best, item.src].find(u => /^https?:/.test(u || '')) || '';
        if (!pic && !url) {
          return note(tab, 0, { kind: 'bad', title: 'PageProof could not read this picture', lines: ['It only exists inside this page. Use Save biggest copy, then drop the file on New search in PageProof.'] });
        }
        const engines = { revGoogle: ['google'], revYandex: ['yandex'], revBing: ['bing'], revAll: ['bing', 'yandex', 'google'] }[id];
        for (const e of engines) await openPictureSearch(e, pic, url, tab);
        return;
      }
      try { await saveAsJpg(item, info, tab, big); } catch (err) {
        note(tab, info.frameId, { kind: 'bad', title: 'Could not save the picture', lines: [String((err && err.message) || err), 'You can still use Inspect this photo, or the browser\'s own "Save image as...".'] });
      }
      return;
    }
    const m = MENU[id];
    if (m) api.tabs.create({ url: api.runtime.getURL(m[1]) });
  });
} catch (e) { /* menus not available */ }

// ---------- Video controls: save this frame (vidbar.js) ----------
// The frame comes drawn from the video, or (when the site won't let the video be read) PageProof
// takes a picture of the visible tab and cuts the video out of it. Saved without a Save As window
// in Downloads › PageProof › Video frames, named with the post and the time in the video. The
// last 5 frames are also kept in PageProof for "Search this frame".
async function saveVideoFrame(msg, tab) {
  if (!tab) return { ok: false };
  let dataUrl = String(msg.dataUrl || '');
  try {
    if (!dataUrl.startsWith('data:image/')) {
      const r = msg.rect || {};
      if (!(r.w > 10 && r.h > 10)) throw new Error('The video is not on screen.');
      const shot = await api.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      const bmp = await createImageBitmap(await (await fetch(shot)).blob());
      const k = bmp.width / Math.max(1, (tab.width || bmp.width / (r.dpr || 1)));
      const sx = Math.round(r.x * k), sy = Math.round(r.y * k), sw = Math.round(r.w * k), sh = Math.round(r.h * k);
      const c = new OffscreenCanvas(sw, sh);
      c.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, sw, sh);
      bmp.close && bmp.close();
      dataUrl = await blobToDataUrl(await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 }));
    }
  } catch (e) {
    note(tab, 0, { kind: 'bad', title: 'Could not save the frame', lines: [String((e && e.message) || e)] });
    return { ok: false };
  }
  const name = String(msg.name || 'video-frame.jpg').replace(/[^\w.\-]+/g, '_').slice(0, 120);
  let id;
  try { id = await api.downloads.download({ url: dataUrl, filename: 'PageProof/Video frames/' + name, conflictAction: 'uniquify', saveAs: false }); } catch (e) {
    note(tab, 0, { kind: 'bad', title: 'Could not save the frame', lines: [String((e && e.message) || e)] });
    return { ok: false };
  }
  const done = await waitForDownload(id);
  const key = 'vframe-' + Date.now();
  try {
    await PP_DB.put({ id: key, time: new Date().toISOString(), dataUrl, name, page: msg.page || tab.url, at: msg.at || '', posted: msg.posted || '' });
    const keys = (await PP_DB.keys()).filter(k2 => String(k2).startsWith('vframe-')).sort();
    for (const k2 of keys.slice(0, -5)) await PP_DB.del(k2);
  } catch (e) { /* Search this frame left out */ }
  const savedAs = ((done && done.filename) || name).split(/[\\/]/).pop();
  note(tab, 0, { kind: 'ok', title: '✓ Saved as JPG', thumb: dataUrl,
    lines: [savedAs, 'Downloads › PageProof › Video frames', msg.at ? 'At ' + msg.at + ' in the video' : '', msg.posted ? 'Posted ' + msg.posted : ''].filter(Boolean),
    links: [{ label: 'Search this frame', msg: { type: 'vidSearch', id: key } }, { label: 'Show in folder', msg: { type: 'showDownload', id } }] });
  return { ok: true, name: savedAs };
}

// ---------- Copy picture link ----------
// The web address of the picture itself (on TikTok slideshows, of the slide you right-clicked).
async function pictureLink(item, tab, info) {
  const url = /^https?:/.test(item.best || '') ? item.best : item.src;
  if (!/^https?:/.test(url || '')) return note(tab, 0, { kind: 'bad', title: 'This picture has no web address', lines: ['It only exists inside this page. Use Save biggest copy to keep the file.'] });
  const copied = await inFrame(tab, 0, ['rclick.js'], t => (window.__ppRC.copy ? window.__ppRC.copy(t) : false), [url]).catch(() => false);
  const exp = typeof PP_TIKTOK !== 'undefined' ? PP_TIKTOK.expires(url) : '';
  const lines = [];
  if (item.slide) lines.push('Slide ' + item.slide.n + (item.slide.of ? ' of ' + item.slide.of : '') + ' of this post.');
  lines.push(url.length > 160 ? url.slice(0, 157) + '…' : url);
  if (exp) lines.push('The site signs this link, so it stops working ' + new Date(exp).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '. Use Save biggest copy to keep the picture.');
  return note(tab, 0, { kind: 'ok', title: copied ? '🔗 Picture link copied' : '🔗 Picture link', lines, links: [{ label: copied ? 'Copy again' : 'Copy link', copy: url }, { label: 'Open', open: url }] });
}

// ---------- Capture a link: open it in a new tab, wait for it to load, then capture ----------
async function captureUrl(url, near, src) {
  if (!/^https?:\/\//i.test(String(url || ''))) return { ok: false, error: 'Only web pages (http or https) can be captured.' };
  if (busy) return { ok: false, error: 'A capture is already running.' };
  const opts = { url, active: true };
  if (near && near.windowId) { opts.windowId = near.windowId; opts.index = near.index + 1; }
  const tab = await api.tabs.create(opts);
  await new Promise(resolve => {
    const t = setTimeout(done, 30000);
    function done() { clearTimeout(t); api.tabs.onUpdated.removeListener(on); resolve(); }
    function on(id, ch) { if (id === tab.id && ch.status === 'complete') done(); }
    api.tabs.onUpdated.addListener(on);
  });
  await sleep(1500);   // let the page finish drawing
  startCapture(await api.tabs.get(tab.id), src);
  return { ok: true };
}

// ---------- Second check-up (pick 12): Capture them one by one ----------
// All evidence's queue sends one page at a time. Only ever started by you pressing Start there:
// marking a copy Stolen never captures by itself. The page opens, is captured, and the capture page
// saves the pack by itself (auto) unless the page looks wrong; then it stays open and the queue stops
// and asks. The site's tab is closed after the capture so a long queue doesn't fill the window.
async function captureQueued(url, near, auto, quick) {
  if (!/^https?:\/\//i.test(String(url || ''))) return { ok: false, error: 'Only web pages (http or https) can be captured.' };
  if (busy) return { ok: false, error: 'Another capture is already running. Wait for it to finish, then press Start again.' };
  const opts = { url, active: true };
  if (near && near.windowId) { opts.windowId = near.windowId; opts.index = near.index + 1; }
  const tab = await api.tabs.create(opts);
  await new Promise(resolve => {
    const t = setTimeout(done, 30000);
    function done() { clearTimeout(t); api.tabs.onUpdated.removeListener(on); resolve(); }
    function on(id, ch) { if (id === tab.id && ch.status === 'complete') done(); }
    api.tabs.onUpdated.addListener(on);
  });
  await sleep(1500);
  busy = true; stopRequested = false;
  try {
    await capture(await api.tabs.get(tab.id), auto, quick ? 'link' : 'stolen', quick);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  } finally {
    busy = false; stopRequested = false;
    api.action.setBadgeText({ text: '' }); newBadge();
    api.tabs.remove(tab.id).catch(() => {});
  }
}

// ---------- Keep searching: keep its pinned tab open ----------
// The helper (runner.html) lives in a small pinned PageProof tab (4.4.3, the chosen pick: no extra
// window or taskbar icon). It writes a heartbeat (fcStatus.beat) every 30 seconds. If that stops
// while Keep searching is on, the tab is opened again. If you close it yourself, it stays closed
// (PageProof shows a "Start it again" button) until the browser is opened again.
async function keepAlive(show, force) {
  const st = await api.storage.local.get(['fcKeep', 'fcStatus', 'fcDrive', 'fcBgJobs', 'fcFiftyWant']);
  // Also open for a big search you started (they run in this tab since 4.11), or the daily batch.
  const big = (st.fcBgJobs || []).length > 0 || !!st.fcFiftyWant;
  if (!big && (!st.fcKeep || !st.fcKeep.on || !st.fcDrive || !st.fcDrive.done)) return;
  const ss = api.storage.session ? await api.storage.session.get('fcClosed').catch(() => ({})) : {};
  if (ss.fcClosed && !force) return;
  // Never open it when every browser window is closed (the browser can keep running in the background).
  const wins = await normalWindows();
  if (!wins.length) return;
  if (api.storage.session) await api.storage.session.remove('fcClosed').catch(() => {});
  // Already open? (Its heartbeat is fresh and its tab is still there.)
  const s = st.fcStatus;
  if (s && s.tabId && Date.now() - s.beat < 90000) {
    try { const t = await api.tabs.get(s.tabId); if (show) await ppShowTab(t.id); return; } catch (e) { /* closed */ }
  }
  // A second helper closes itself if one is already running (see runner.js).
  // 4.57: in the separate minimized searching window when that is picked (the default).
  const sw = await ppSearchWindowBg();
  let t;
  if (sw != null) {
    t = await ppOpenSearchTab(api.runtime.getURL('runner.html'));
    if (show) await ppShowTab(t.id).catch(() => {});
  } else {
    const win = wins.find(w => w.focused) || wins[0];
    t = await api.tabs.create({ windowId: win.id, url: api.runtime.getURL('runner.html'), pinned: true, index: 0, active: !!show });
  }
  // Browsers put quiet tabs to sleep to save memory; this one must stay awake to keep searching.
  api.tabs.update(t.id, { autoDiscardable: false }).catch(() => {});
  runnerTab = t.id;
  // 2026-12-03 (Ben): say "Starting" the moment the tab opens. Before, the old "closed" stayed up
  // (Stopped · Fix it, "Keep searching is stopped") until the new tab got through its first round,
  // which took about 30 seconds after a browser start, while it was already running.
  const now = (await api.storage.local.get('fcStatus')).fcStatus;
  if (!now || now.state === 'closed' || now.tabId !== t.id) await api.storage.local.set({ fcStatus: { ...(now || {}), state: 'starting', text: 'Starting the search window…', beat: Date.now(), tabId: t.id, jobTab: null, current: null } }).catch(() => {});
}
let runnerTab = null;
// Your own browser windows (the minimized searching window doesn't count).
const normalWindows = async () => { try { return (await api.windows.getAll({ windowTypes: ['normal'], populate: true })).filter(w => !isSearchWin(w)); } catch (e) { return [{ id: undefined }]; } };

// ---------- 4.57 : one separate minimized "PageProof searching" window ----------
// Every search tab opens there instead of pinned in your own window (Settings: Keep searching ›
// Where searches run). It opens sized like a normal window (so the search pages lay out properly)
// and minimizes straight away. Closed by hand: a new one opens the next time a search needs it,
// and Keep searching comes back as before. It closes by itself with your last own window, so the
// browser never keeps running in the background because of it.
const SW_PAGE = api.runtime.getURL('searchwin.html');
let swId = null, swLast = null, swMaking = null;
const isSearchWin = w => !!(w && ((swId != null && w.id === swId) || (w.tabs || []).some(t => (t.url || t.pendingUrl || '').startsWith(SW_PAGE))));
async function swPlace() { try { return (await api.storage.local.get('ppSearchPlace')).ppSearchPlace === 'pinned' ? 'pinned' : 'window'; } catch (e) { return 'window'; } }
async function swRemember(id) { swId = id; if (id != null) swLast = id; if (api.storage.session) await api.storage.session.set({ ppSwId: id }).catch(() => {}); }
async function swFind() {
  if (swId == null && api.storage.session) { try { const r = await api.storage.session.get('ppSwId'); if (r.ppSwId != null) { swId = r.ppSwId; swLast = swId; } } catch (e) { /* none */ } }
  if (swId != null) { try { await api.windows.get(swId); return swId; } catch (e) { await swRemember(null); } }
  try { const tabs = await api.tabs.query({ url: SW_PAGE + '*' }); if (tabs.length) { await swRemember(tabs[0].windowId); return swId; } } catch (e) { /* none */ }
  return null;
}
// The searching window's number, opening it if needed. null = use pinned tabs.
async function ppSearchWindowBg(make = true) {
  if (await swPlace() !== 'window' || !api.windows) return null;
  const have = await swFind();
  if (have != null || !make) return have;
  if (!(await normalWindows()).length) return null;   // every own window is closed
  if (!swMaking) swMaking = (async () => {
    let w;
    try { w = await api.windows.create({ url: SW_PAGE, type: 'normal', focused: false, width: 1280, height: 900 }); }
    catch (e) { try { w = await api.windows.create({ url: SW_PAGE, focused: false }); } catch (e2) { return null; } }
    await swRemember(w.id);
    try { await api.windows.update(w.id, { state: 'minimized' }); } catch (e) { /* stays open behind */ }
    return w.id;
  })().finally(() => { swMaking = null; });
  return swMaking;
}
// One of your own windows (the one you used last), where a search tab is made before it moves.
async function ppOwnWindowBg() {
  const wins = await normalWindows();
  if (!wins.length || wins[0].id === undefined) return null;
  try { const f = await api.windows.getLastFocused({ windowTypes: ['normal'] }); if (f && wins.some(w => w.id === f.id)) return f.id; } catch (e) { /* none */ }
  return (wins.find(w => w.focused) || wins[0]).id;
}
async function swClose() { const id = await swFind(); if (id == null) return; await api.storage.local.set({ ppRunnerQuit: Date.now() }).catch(() => {}); await swRemember(null); await api.windows.remove(id).catch(() => {}); }
// Nothing left in the searching window but its own page: close it after 2 quiet minutes, so no
// empty window sits in the taskbar (Keep searching off and the last search done).
let swIdle = null;
api.tabs.onRemoved.addListener((id, info) => {
  if (info.isWindowClosing || swId == null || info.windowId !== swId) return;
  clearTimeout(swIdle);
  swIdle = setTimeout(async () => {
    try { const w = await api.windows.get(swId, { populate: true }); if (w.tabs.every(t => (t.url || t.pendingUrl || '').startsWith(SW_PAGE))) await swClose(); } catch (e) { /* gone */ }
  }, 120000);
});
if (api.windows) {
  api.windows.onRemoved.addListener(async id => {
    if (id === swId) { await swRemember(null); return; }
    // Your last own window closed: close the searching window too.
    setTimeout(async () => { if (!(await normalWindows()).length) swClose(); }, 500);
  });
}
// Settings changed: move searching to the new place (Keep searching carries on where it was).
api.storage.onChanged.addListener(async (ch, area) => {
  if (area !== 'local' || !ch.ppSearchPlace) return;
  const st = (await api.storage.local.get('fcStatus')).fcStatus;
  await api.storage.local.set({ ppRunnerQuit: Date.now() }).catch(() => {});
  if (st && st.tabId) await api.tabs.remove(st.tabId).catch(() => {});
  if (runnerTab != null && (!st || runnerTab !== st.tabId)) await api.tabs.remove(runnerTab).catch(() => {});
  if (ch.ppSearchPlace.newValue === 'pinned') await swClose();
  setTimeout(() => keepAlive(false, true), 1500);
});
// You closed the helper tab yourself (not by closing the whole window): it stays closed until the
// browser opens again, or you press Start it again in PageProof.
// 4.15 ("closing the wrong thing"): a Keep searching tab closed by hand comes straight back,
// pinned and in the background, and carries on. Home says so, with "Keep it stopped". Closed 3
// times in 10 minutes means someone really wants it closed: then it stays closed as before.
api.tabs.onRemoved.addListener(async (id, info) => {
  const st = (await api.storage.local.get('fcStatus')).fcStatus;
  if (id !== runnerTab && !(st && st.tabId === id)) return;
  runnerTab = null;
  await api.storage.local.set({ fcStatus: { ...(st || {}), state: 'closed', beat: 0 } }).catch(() => {});
  if (info.isWindowClosing && !(info.windowId === swLast && (await normalWindows()).length)) return;
  const quit = (await api.storage.local.get('ppRunnerQuit')).ppRunnerQuit;
  if (quit && Date.now() - quit < 15000) return;          // PageProof closed it itself
  const r = (await api.storage.local.get('fcReopened')).fcReopened || { times: [] };
  const times = (r.times || []).filter(t => Date.now() - t < 10 * 60000);
  if (times.length >= 2) {
    if (api.storage.session) api.storage.session.set({ fcClosed: Date.now() }).catch(() => {});
    await api.storage.local.set({ fcReopened: { times: [], at: 0 } }).catch(() => {});
    return;
  }
  await api.storage.local.set({ fcReopened: { times: [...times, Date.now()], at: Date.now(), seen: false } }).catch(() => {});
  setTimeout(() => keepAlive(false, true), 1500);
});
// A browser window opened again: start Keep searching again (it closed with the last window).
api.windows.onCreated.addListener(w => { if (w && w.type === 'normal' && w.id !== swId && !swMaking) setTimeout(() => keepAlive(false), 3000); });
// Daily batch at the time you picked (weekdays), if "Start by itself" is on.
async function fiftySchedule() {
  if (!api.alarms) return;
  await api.alarms.clear('fcFifty');
  const k = (await api.storage.local.get('fcKeep')).fcKeep;
  if (!k || !k.fiftyAuto) return;
  const [hh, mm] = String(k.fiftyTime || '09:00').split(':').map(Number);
  const when = new Date(); when.setHours(hh || 0, mm || 0, 0, 0);
  if (when.getTime() <= Date.now()) when.setDate(when.getDate() + 1);
  api.alarms.create('fcFifty', { when: when.getTime(), periodInMinutes: 1440 });
}
// Stability (2026-12-23): with the browser closed at the picked time, the daily batch of that day never
// came: the timer was simply set for tomorrow. Now it starts when the browser opens later that day
// (work days, before 6 PM, and only if no daily batch was started that day yet), as Breaking News does.
async function fiftyLate() {
  const k = (await api.storage.local.get('fcKeep')).fcKeep, now = new Date(), day = now.toDateString();
  if (!k || !k.fiftyAuto || now.getDay() === 0 || now.getDay() === 6 || now.getHours() >= 18) return false;
  const [hh, mm] = String(k.fiftyTime || '09:00').split(':').map(Number);
  const when = new Date(); when.setHours(hh || 0, mm || 0, 0, 0);
  const st = await api.storage.local.get(['fcFiftyDay', 'fcFiftyWant']);
  if (when.getTime() > now.getTime() || st.fcFiftyDay === day || st.fcFiftyWant) return false;
  const jobs = await RS_DB.since('jobs', new Date(day).getTime()).catch(() => []);
  if (jobs.some(j => j.kind === 'fifty')) return false;
  await api.storage.local.set({ fcFiftyWant: Date.now(), fcFiftyDay: day });
  return true;
}
// The number of new copies on the toolbar icon (when no capture is running).
async function newBadge() {
  if (busy) return;
  try {
    // The pop-up's numbers are worked out here too, so the pop-up opens with them ready (2026-12-01).
    const n = typeof FC !== 'undefined' ? (FC.popNums ? (await FC.popNums()).nNew : await FC.countNew()) : await new Promise((res, rej) => {
      const r = indexedDB.open('pageproof-fc');
      r.onerror = () => rej(r.error);
      r.onupgradeneeded = () => { r.transaction.abort(); rej(new Error('none')); };
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('copies')) { db.close(); return res(0); }
        const q = db.transaction('copies').objectStore('copies').index('status').count('new');
        q.onsuccess = () => { db.close(); res(q.result); }; q.onerror = () => { db.close(); rej(q.error); };
      };
    });
    // A red "!" wins: Google Drive is waiting for its one click (see driveNudge).
    if ((await api.storage.local.get('fcNeedsAllow')).fcNeedsAllow) { api.action.setBadgeBackgroundColor({ color: '#E11D48' }); api.action.setBadgeText({ text: '!' }); return; }
    // No number and no red dot on the icon (4.92: there are nearly always new copies, so a
    // dot never went away). The count is only in the icon's tooltip. Don't add a dot back.
    api.action.setBadgeText({ text: '' });
    api.action.setTitle({ title: n ? 'PageProof: ' + n + ' new ' + (n === 1 ? 'copy' : 'copies') + ' found' : 'PageProof' });
  } catch (e) { /* nothing found yet */ }
}
// ---------- after an update or a Reload: a fresh Keep searching tab (4.9.4) ----------
// An update (or Reload on the extensions page) leaves the old pinned Keep searching tab running
// old code, or cut off from PageProof altogether, so Keep searching quietly stopped working. So
// on every update PageProof closes the old Keep searching tab, its search tab and any search site
// tabs left over from before, then opens a fresh Keep searching tab. The same happens if the
// background starts and finds it is a new version (in case the update signal was missed).
const MY_VER = api.runtime.getManifest().version;
const OWN = api.runtime.getURL('');
const SEARCH_SITE = /^https?:\/\/([^/]+\.)?(google\.[a-z.]+|yandex\.[a-z.]+|ya\.ru|bing\.com|lens\.google\.com)(\/|$)/i;
let freshP = null;
function freshStart() {
  if (!freshP) freshP = (async () => {
    const all = await api.storage.local.get(null).catch(() => ({}));
    const prevVer = all.ppRunVer || '';
    await api.storage.local.set({ ppRunVer: MY_VER }).catch(() => {});
    const st = all.fcStatus || {};
    const shut = async (id, ok) => {
      if (!id && id !== 0) return;
      try { const t = await api.tabs.get(+id); if (ok(t)) await api.tabs.remove(t.id); } catch (e) { /* already closed */ }
    };
    // Is it one of PageProof's own pages? (If the browser hides the address, a pinned tab is.)
    const ownPage = t => t.url ? t.url.startsWith(OWN) : !!t.pinned;
    await api.storage.local.set({ ppRunnerQuit: Date.now() }).catch(() => {});
    await sleep(300);
    await shut(st.tabId, ownPage);     // the old Keep searching tab
    await shut(st.jobTab, ownPage);    // the photo it was searching
    // Any other copies of the Keep searching page or a pinned Keep searching photo search.
    try {
      for (const t of await api.tabs.query({})) {
        if (!t.url || !t.url.startsWith(OWN)) continue;
        if (t.url.startsWith(OWN + 'runner.html') || (t.pinned && t.url.startsWith(OWN + 'revsearch.html'))) await api.tabs.remove(t.id).catch(() => {});
      }
    } catch (e) { /* no tab list */ }
    // Search site tabs from before the update: nothing reports to them any more.
    const marks = Object.keys(all).filter(k => k.startsWith('rsTabL:'));
    for (const k of marks) await shut(k.slice(7), t => SEARCH_SITE.test(t.url || t.pendingUrl || ''));
    if (marks.length) await api.storage.local.remove(marks).catch(() => {});
    runnerTab = null;
    await api.storage.local.set({ fcStatus: { ...st, state: 'closed', beat: 0, tabId: null, jobTab: null } }).catch(() => {});
    if (api.storage.session) await api.storage.session.remove('fcClosed').catch(() => {});
    await sleep(1500);
    await keepAlive(false, true);
    // 4.64 : everything else that was running picks up too (see pickUpAfterUpdate).
    await pickUpAfterUpdate(prevVer, all);
  })().catch(e => console.warn('PageProof fresh start', e));
  return freshP;
}
// Tab numbers start again when the browser restarts, so the old marks mean nothing then.
// A searching window the browser brought back from last time ("continue where you left off"):
// close it. A fresh minimized one opens when a search needs it.
async function swCloseRestored() { try { const tabs = await api.tabs.query({ url: SW_PAGE + '*' }); if (tabs.length) await api.storage.local.set({ ppRunnerQuit: Date.now() }).catch(() => {}); for (const w of new Set(tabs.map(t => t.windowId))) await api.windows.remove(w).catch(() => {}); await swRemember(null); } catch (e) { /* none */ } }
// Saved items by the start of their name (FC.storedLike when fc-store.js loaded, else read all).
const bgLike = async prefix => { if (typeof FC !== 'undefined' && FC.storedLike) return FC.storedLike(prefix); const all = await api.storage.local.get(null), out = {}; for (const k of Object.keys(all)) if (k.startsWith(prefix)) out[k] = all[k]; return out; };
async function forgetSearchTabs() {
  try { const all = await bgLike('rsTabL:'); const marks = Object.keys(all); if (marks.length) await api.storage.local.remove(marks); } catch (e) { /* nothing saved */ }
}

// ---------- 4.64 : everything that was running carries on after an update ----------
// An update (Update-PageProof.cmd, then Reload) restarts PageProof, and the browser closes every
// PageProof tab. What carries on, and how:
//  - Keep searching, its watch list, credit steps and folder checks: the Keep searching
//    tab opens again (freshStart above) and they carry on from what they saved.
//  - Big searches (New search, Daily batch, photos you picked): still in line (fcBgJobs), so the
//    Keep searching tab starts them again; each one carries on from the photo it had reached.
//  - Daily batch that was still getting its photos ready: asked for again (fcFiftyWant stays).
//  - PageProof pages you had open (Copies found with its post checks, account reader, previews;
//    a Credit search "Search now"): opened again at the same place, in the background, and their
//    work starts again from what was saved.
//  - Pause stays as it was: a paused search stays paused, nothing new opens for it.
// Each open PageProof page notes itself (ppPage:<tab>, app.js). A tab you close yourself is
// forgotten 3 seconds later; tabs the browser closes for the update are not (the background
// stops first), so they are the ones opened again.
async function reopenPages() {
  const all = await bgLike('ppPage:').catch(() => ({}));
  const keys = Object.keys(all);
  if (!keys.length) return 0;
  await api.storage.local.remove(keys).catch(() => {});
  const now = Date.now();
  const want = keys.map(k => ({ id: +k.slice(7), ...all[k] })).filter(p => p && now - (p.beat || 0) < 3 * 864e5)
    .sort((a, b) => (a.win - b.win) || (a.index - b.index)).slice(0, 6);
  const wins = await normalWindows();
  let n = 0;
  for (const p of want) {
    // n: these tabs start one after another, not all at once (app.js ppBackTurn)
    const url = OWN + 'app.html?back=1&n=' + n + '#' + String(p.hash || 'home').replace(/^#/, '');
    // Still there (a browser that keeps them, cut off from PageProof): load it again with the new code.
    try { const t = await api.tabs.get(p.id); if ((t.url || '').startsWith(OWN + 'app.html')) { await api.tabs.update(t.id, { url }); n++; continue; } } catch (e) { /* closed, as usual */ }
    const win = wins.find(w => w.id === p.win) || wins.find(w => w.focused) || wins[0];
    if (!win) break;
    const opts = { url, active: false, ...(win.id !== undefined ? { windowId: win.id } : {}), ...(p.pinned ? { pinned: true } : {}) };
    try { await api.tabs.create({ ...opts, ...(p.index >= 0 && win.id === p.win ? { index: p.index } : {}) }); n++; }
    catch (e) { try { await api.tabs.create(opts); n++; } catch (e2) { /* no window */ } }
  }
  return n;
}
// ---------- 2026-12-17 (Ben, pick 1): everyone has a pinned PageProof tab ----------
// When the browser starts and after every update, PageProof looks for a pinned PageProof page in
// your own windows. If there is none, it pins Home at the far left, in the background. Never a
// second one (a pinned page that came back by itself, or was opened again after the update,
// counts). Closed by hand: it comes back the next time the browser starts. Not before the
// first-time setup is done (the setup page pins itself when you finish, app.js ppPinMe).
const isOwnApp = t => (t.url || t.pendingUrl || '').startsWith(OWN + 'app.html');
async function pinHome(afterUpdate) {
  try {
    if (!(await api.storage.local.get('ppSetupDone')).ppSetupDone) return false;
    const wins = await normalWindows();
    if (!wins.length || wins[0].id === undefined) return false;
    if (wins.some(w => (w.tabs || []).some(t => t.pinned && isOwnApp(t)))) return false;
    const win = wins.find(w => w.focused) || wins[0];
    await api.tabs.create({ windowId: win.id, url: OWN + 'app.html' + (afterUpdate ? '?back=1' : '') + '#home', pinned: true, active: false, index: 0 });
    return true;
  } catch (e) { return false; }
}
// At browser start the browser first brings back the tabs it had (a pinned PageProof tab among
// them), so PageProof waits a little before looking.
api.runtime.onStartup.addListener(() => { setTimeout(() => pinHome(false), 10000); });
// The browser restarted: tab numbers start again, so the old notes of open pages mean nothing.
// (Pages the browser brings back by itself note themselves again after this started: kept.)
const PAGES_T0 = Date.now();
api.runtime.onStartup.addListener(async () => {
  try { const all = await bgLike('ppPage:'); const k = Object.keys(all).filter(x => x.startsWith('ppPage:') && !((all[x] || {}).beat >= PAGES_T0)); if (k.length) await api.storage.local.remove(k); } catch (e) { /* nothing saved */ }
});
// A PageProof page you closed yourself: forgotten, so it never comes back after an update. Done a
// moment later, so the tabs the browser closes while PageProof itself restarts are kept.
api.tabs.onRemoved.addListener(id => { setTimeout(() => api.storage.local.remove('ppPage:' + id).catch(() => {}), 3000); });
// Lighter search pages: the tab's rules go with it (social.js ppLightTab).
api.tabs.onRemoved.addListener(id => { try { const r = 800000000 + (id % 50000000) * 2; api.declarativeNetRequest.updateSessionRules({ removeRuleIds: [r, r + 1] }).catch(() => {}); } catch (e) { /* none */ } });
// What was running, in a few words, for the "Picked up after the update" note (app.js, runner.js).
async function pickUpAfterUpdate(prevVer, before) {
  const st = before || {};
  const paused = !!st.fcPause;
  const items = [];
  if (st.fcKeep && st.fcKeep.on && st.fcDrive && st.fcDrive.done) items.push(paused ? 'Keep searching (still paused, as you left it)' : 'Keep searching, with its watch list, credit steps and folder checks');
  const big = (st.fcBgJobs || []).length;
  if (big) items.push((big === 1 ? 'Your big search, from the photo it had reached' : big + ' big searches, each from the photo it had reached') + (paused ? ' (still paused)' : ''));
  if (st.fcFiftyWant) items.push('Daily batch' + (paused ? ' (still paused)' : ''));
  const cr = st.fcCreditRun;
  if (cr && !cr.end && Date.now() - (cr.beat || 0) < 30 * 60000) items.push('Credit search for ' + cr.client + ', from the wording it had reached');
  // Saved before the pages open, so they know straight away that an update happened (a Credit
  // search "Search now" then carries on at once, see fc-watch.js resumeRun).
  const note = { at: Date.now(), from: prevVer, to: MY_VER, items, paused, seen: false };
  await api.storage.local.set({ ppPickedUp: note }).catch(() => {});
  const pages = await reopenPages().catch(() => 0);
  await sleep(500);
  await pinHome(true);
  if (pages) items.push(pages === 1 ? 'The PageProof page you had open, with its checks' : 'The ' + pages + ' PageProof pages you had open, with their checks');
  await api.storage.local.set({ ppPickedUp: { ...note, items } }).catch(() => {});
}
api.storage.local.get('ppRunVer').then(r => {
  if (r.ppRunVer === MY_VER) return;
  if (r.ppRunVer) freshStart(); else api.storage.local.set({ ppRunVer: MY_VER });
}).catch(() => {});

// ---------- the morning nudge: Google Drive needs one click after the browser restarts ----------
// The browser forgets PageProof's permission to read the photos folder when it closes. Until
// someone clicks Allow, nothing can be searched. So when searching is switched on (Keep searching
// or the daily batch starting by itself), the toolbar icon shows a red "!" and, once after the
// browser starts, a notification says so.
async function driveNeedsClick() {
  try {
    const h = await new Promise((res, rej) => {
      const r = indexedDB.open('pageproof-rs');
      r.onerror = () => rej(r.error);
      r.onupgradeneeded = () => { r.transaction.abort(); rej(new Error('none')); };
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('handles')) { db.close(); return res(null); }
        const q = db.transaction('handles').objectStore('handles').get('fcRoot');
        q.onsuccess = () => { db.close(); res(q.result); }; q.onerror = () => { db.close(); rej(q.error); };
      };
    });
    if (!h || !h.queryPermission) return null;
    // Bug and speed check (2026-12-01): Drive's answer has a time limit here too (no answer = not known).
    const p = await Promise.race([h.queryPermission({ mode: 'read' }), new Promise(r => setTimeout(() => r(null), 10000))]);
    return p === null ? null : p !== 'granted';
  } catch (e) { return null; }
}
// 4.95: why the browser dropped the permission. 'update' = PageProof was just updated (every
// PageProof tab closes then), 'restart' = the browser just started, 'closed' = no PageProof tab
// was open (or the browser let a one-time "Allow this time" run out). Only "Allow on every visit"
// survives all three; a permission that came through an update or restart by itself is noted
// as remembered (fcAllowKept).
function driveCause(st, now = Date.now()) {
  const recent = t => t && now - t < 15 * 60000;
  return recent(st.ppUpdatedAt) ? 'update' : recent(st.ppStartedAt) ? 'restart' : 'closed';
}
async function driveNudge(notify) {
  const st = await api.storage.local.get(['fcKeep', 'fcDrive', 'fcNeedsAllow', 'fcDriveOk', 'ppUpdatedAt', 'ppStartedAt', 'fcAllowKept', 'fcAllowLog']);
  const wanted = st.fcDrive && st.fcDrive.done && st.fcKeep && (st.fcKeep.on || st.fcKeep.fiftyAuto);
  const ans = wanted ? await driveNeedsClick() : false;
  // A PageProof page read Drive in the last 3 minutes (fcDriveOk): that wins over this
  // background check, which can say "needs a click" while the pages read the photos fine.
  const okLately = !!(st.fcDriveOk && Date.now() - st.fcDriveOk < 3 * 60000);
  const need = ans === true && !okLately;
  const cause = driveCause(st);
  if (ans !== null && !!st.fcNeedsAllow !== need) {   // null = Drive didn't say: leave the note as it is
    const ch = { fcNeedsAllow: need ? Date.now() : 0, fcNeedsAllowWhy: need ? cause : '' };
    if (need) ch.fcAllowLog = [...(st.fcAllowLog || []), { at: Date.now(), lost: cause }].slice(-40);
    await api.storage.local.set(ch); newBadge();
  }
  // Came through an update or restart without a click: the browser remembers it.
  if (ans === false && wanted && cause !== 'closed') {
    const since = Math.max(st.ppUpdatedAt || 0, st.ppStartedAt || 0);
    if (!st.fcAllowKept || st.fcAllowKept.at < since) await api.storage.local.set({ fcAllowKept: { at: Date.now(), after: cause } });
  }
  if (need && notify && api.notifications) {
    api.notifications.create('fcAllow', { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: 'PageProof: one click to start the daily batch',
      message: 'Your browser asks once after it restarts. Click here, then press Allow, and PageProof starts searching your photos.', priority: 2, requireInteraction: true });
  }
}
if (api.alarms) {
  // Only made when it isn't there: making it again with every start of this background page put its
  // next minute off each time, so on a busy day Keep searching could go unwatched for long.
  api.alarms.get('fcKeep').then(a => { if (!a) api.alarms.create('fcKeep', { periodInMinutes: 1 }); }).catch(() => {});
  api.alarms.onAlarm.addListener(async a => {
    if (a.name === 'fcKeep') {
      newBadge(); driveNudge(false);
      // A timed pause ends by itself (big batch #3).
      try { if (typeof FC !== 'undefined' && FC.pauseCheck && await FC.pauseCheck()) keepAlive(false); } catch (e) { /* checked again next minute */ }
      const st = (await api.storage.local.get('fcStatus')).fcStatus;
      if (!st || Date.now() - st.beat > 90000) keepAlive(false);
    }
    if (a.name === 'fcFifty') {
      const d = new Date().getDay();
      if (d === 0 || d === 6) return;
      // The pinned Keep searching tab gets the photos ready and runs them (4.11): no page opens.
      await api.storage.local.set({ fcFiftyWant: Date.now(), fcFiftyDay: new Date().toDateString() });
      keepAlive(false, true);
    }
  });
}
// Breaking News every morning (2026-12-02): at the time picked, the open PageProof page searches
// yesterday; with none open, one opens in the background (app.html#bn?auto=1) and does it.
async function bnSchedule() {
  if (!api.alarms) return;
  await api.alarms.clear('bnMorning');
  const b = (await api.storage.local.get('bnAuto')).bnAuto;
  if (!b || !b.on) return;
  const [hh, mm] = String(b.time || '07:00').split(':').map(Number);
  const when = new Date(); when.setHours(hh || 0, mm || 0, 0, 0);
  if (when.getTime() <= Date.now()) when.setDate(when.getDate() + 1);
  api.alarms.create('bnMorning', { when: when.getTime(), periodInMinutes: 1440 });
}
async function bnMorning() {
  const pages = await api.tabs.query({ url: api.runtime.getURL('app.html') + '*' }).catch(() => []);
  if (pages.length) { api.runtime.sendMessage({ type: 'bnAutoRun' }).catch(() => {}); return; }
  if (!(await normalWindows()).length) return;
  await api.tabs.create({ url: api.runtime.getURL('app.html#bn?auto=1'), active: false, pinned: false });
}
// A news photo as a data address, for the portal fill box (it cannot download other sites' pictures).
async function bnPicData(url) {
  if (!/^https?:\/\//i.test(String(url || ''))) return { ok: false, error: 'not a web picture' };
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined });
  if (!r.ok) return { ok: false, error: 'the site answered ' + r.status };
  const b = await r.blob();
  if (b.size > 15e6) return { ok: false, error: 'too big' };
  const bytes = new Uint8Array(await b.arrayBuffer());
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { ok: true, type: b.type || 'image/jpeg', data: btoa(bin) };
}
// The update bar (2026-12-16): look on the downloads page for a newer version every 2 hours, and
// a minute after the browser starts. Only reads a small file; never downloads or installs anything.
if (api.alarms && typeof PP_UPBAR !== 'undefined') {
  api.alarms.get('ppUpBar').then(a => { if (!a) api.alarms.create('ppUpBar', { delayInMinutes: 1, periodInMinutes: 120 }); }).catch(() => {});
  api.alarms.onAlarm.addListener(a => { if (a.name === 'ppUpBar') PP_UPBAR.check().catch(() => {}); });
  api.runtime.onStartup.addListener(() => { api.alarms.create('ppUpBar', { delayInMinutes: 1, periodInMinutes: 120 }); });
}
if (api.alarms) api.alarms.onAlarm.addListener(a => { if (a.name === 'bnMorning' || a.name === 'bnRetry') bnMorning().catch(e => console.warn('PageProof Breaking News:', e)); });
// Pick 3 (2026-12-02): a Breaking News day Google skipped (robot check) runs again after its rest.
async function bnRetrySchedule() {
  if (!api.alarms) return;
  const b = (await api.storage.local.get('bnRetry')).bnRetry;
  if (!b || !(b.at > 0)) { await api.alarms.clear('bnRetry'); return; }
  api.alarms.create('bnRetry', { when: Math.max(Date.now() + 60000, b.at) });
}
api.storage.onChanged.addListener(ch => {
  if (ch.bnAuto) bnSchedule();
  if (ch.bnRetry) bnRetrySchedule();
  if (ch.fcKeep) { fiftySchedule(); driveNudge(false); }
  if (ch.fcNeedsAllow) newBadge();
  if (ch.fcChanged || ch.rsHidden || ch.fcShownCountries || ch.fcPursueSites || ch.ppShowGov) { clearTimeout(badgeT); badgeT = setTimeout(newBadge, 2000); }
});
let badgeT = null;
api.runtime.onStartup.addListener(() => { api.storage.local.set({ ppStartedAt: Date.now() }).catch(() => {}); forgetSearchTabs(); fiftySchedule(); bnSchedule(); bnRetrySchedule().catch(() => {}); Promise.all([swCloseRestored(), fiftyLate().catch(e => console.warn('PageProof daily batch:', e))]).then(() => keepAlive(false, true)); newBadge(); driveNudge(true); });
api.runtime.onInstalled.addListener(d => {
  fiftySchedule(); bnSchedule(); newBadge();
  if (d.reason === 'update') { api.storage.local.set({ ppUpdatedAt: Date.now() }).catch(() => {}); freshStart(); }
  // 2026-12-17 (Ben): Faster is the default pace now; a computer still on Steady moves to it once.
  if (d.reason === 'update' && typeof FC !== 'undefined' && FC.paceUp) FC.paceUp().catch(() => {});
  if (d.reason === 'install') api.tabs.create({ url: api.runtime.getURL('app.html#setup') });
  // 4.13.1: PageProof no longer asks GitHub for new versions (hands updates out himself). Forget the old notes.
  if (d.reason === 'update') api.storage.local.remove(['ppUpdate', 'ppGhToken']).catch(() => {});
  if (api.alarms) api.alarms.clear('rsDaily');
});
// A search site tab asks "am I one of PageProof's search tabs?" (rsearch.js), to show the
// PageProof logo. The results page marks its tabs in session storage (rsTab:<id>).
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'rsIsMine' || !sender.tab || sender.id !== api.runtime.id) return false;
  if (!api.storage.session) { sendResponse({ mine: false }); return false; }
  const k = 'rsTab:' + sender.tab.id;
  api.storage.session.get(k).then(r => sendResponse({ mine: !!r[k] })).catch(() => sendResponse({ mine: false }));
  return true;
});
// 2026-12-07 (Ben: "skip the default tab and only go through exact and visual"): a Google Lens
// search used to load Google's default "All" results page in full, then move on to Exact matches
// and Visual matches. In PageProof's own Google search tabs (rsTab:<id>) the move now happens
// as soon as Google sends the tab to its default results page, so that page is never loaded.
// Only Lens result pages (their address carries vsrid or lns_), never a typed Google search,
// never a page that already shows a tab (udm). If this misses, rsearch.js moves on as before.
// 2026-12-10: SWITCHED OFF. On a coworker's Chrome, changing the address while Google was still
// setting up the Lens search made Google drop the search and show its home page (/webhp?udm=48):
// every Google search failed all day. rsearch.js moves on from Google's first page through Google's
// own tab link instead, which works on every browser. Never change a Lens tab's address mid-load.
// 4.50 (pick): the clock for PageProof's search tabs. A search tab sits in the background,
// and the browser stretches every short wait in a hidden tab to at least a second (tested: ten
// waits of 0.15 s took 10 s). rsearch.js asks here instead: "answer me in N ms". The background's
// own timers are not slowed down. Only waits up to 5 seconds, only from search tabs.
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'rsSleep' || !sender.tab || sender.id !== api.runtime.id) return false;
  setTimeout(() => { try { sendResponse(true); } catch (e) { /* tab gone */ } }, Math.max(0, Math.min(5000, +msg.ms || 0)));
  return true;
});
// 4.110 (Ben, 2026-12-02): Google now hides every result behind a coded link
// (google.com/goto?url=<code>), so the website a result points to is no longer in the page.
// Each coded link is a plain redirect: the background asks Google for it, notes where the
// redirect points (webRequest), and stops right there, so the website itself is never opened.
// Only Google's own /goto and /url links, only for PageProof's search tabs and readers.
const GOTO_WAIT = new Map(), GOTO_REQ = new Map(), GOTO_NEXT = new Map();
const GOTO_OK = u => { try { const x = new URL(u); return /(^|\.)google\.[a-z.]+$/.test(x.hostname) && (x.pathname === '/goto' || x.pathname === '/url'); } catch (e) { return false; } };
const gotoKey = u => { try { return new URL(u).href; } catch (e) { return String(u); } };
try {
  api.webRequest.onBeforeRedirect.addListener(d => {
    const key = GOTO_REQ.get(d.requestId) || gotoKey(d.url), done = GOTO_WAIT.get(key);
    if (!done) return;
    // Google may send it through another of its own links first: follow along to the website.
    if (GOTO_OK(d.redirectUrl)) { GOTO_REQ.set(d.requestId, key); return; }
    GOTO_REQ.delete(d.requestId);
    done(d.redirectUrl);
  }, { urls: ['*://*.google.com/goto*', '*://*.google.com/url*'] });
} catch (e) { /* no webRequest here */ }
function gotoOne(url) {
  const key = gotoKey(url);
  // Bug check 2026-12-02: the same coded link asked twice at once (two search pages, or a search
  // page and Breaking News) used to replace the first question's answer slot, so the second
  // question never got an answer and its search page waited until its time ran out. Now both
  // share the one question to Google.
  const had = GOTO_WAIT.get(key);
  if (had && had.answer) return had.answer;
  let finish = null;
  const answer = new Promise(resolve => {
    const ctrl = new AbortController();
    let t = null;
    finish = v => {
      if (GOTO_WAIT.get(key) !== finish) return;
      GOTO_WAIT.delete(key); clearTimeout(t);
      for (const [id, k] of GOTO_REQ) if (k === key) GOTO_REQ.delete(id);
      try { ctrl.abort(); } catch (e) { /* fine */ }
      resolve(v || '');
    };
    GOTO_WAIT.set(key, finish);
    t = setTimeout(() => finish(''), 8000);
    fetch(url, { credentials: 'include', redirect: 'follow', signal: ctrl.signal, cache: 'no-store' })
      // No redirect seen: the answer may still be the address it ended on.
      .then(async r => {
        if (r && r.redirected && r.url && !GOTO_OK(r.url)) return finish(r.url);
        // 2026-12-10 (Ben: Breaking News found 1 of Stephen Yang's 6 articles; Google had listed
        // all 6): after the first one or two coded links, Google answers the rest with a short
        // "Verifying your request, you'll be able to continue in a few seconds" page that names
        // the next link and how long to wait. That page used to count as "no answer", so the
        // link was dropped. Now the wait and the next link are kept (see gotoReal).
        if (r && r.ok && GOTO_WAIT.get(key) === finish) {
          const t = await r.text().catch(() => '');
          const m = /redirectUrl\s*=\s*'([^']+)'/.exec(t), dm = /delayMillis\s*=\s*(\d+)/.exec(t);
          if (m) {
            const raw = m[1].replace(/\\x([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/&amp;/g, '&');
            try { const next = new URL(raw, url).href; if (GOTO_OK(next)) GOTO_NEXT.set(key, { next, delay: Math.min(+(dm ? dm[1] : 5000) || 5000, 90000) }); } catch (e) { /* no next link */ }
          }
        }
        finish('');
      })
      .catch(() => finish(''));
  });
  finish.answer = answer;
  return answer;
}
// A coded link, following Google's "verifying your request" wait page when it shows one (up to
// 3 times), as long as the time allowed lasts.
async function gotoReal(url, until) {
  let u = url;
  for (let k = 0; k < 4; k++) {
    const real = await gotoOne(u);
    if (real) return real;
    const nx = GOTO_NEXT.get(gotoKey(u)); GOTO_NEXT.delete(gotoKey(u));
    if (!nx || Date.now() + nx.delay + 3000 > until) return '';
    await new Promise(r => setTimeout(r, nx.delay + 400));
    u = nx.next;
  }
  return '';
}
async function gotoMany(urls, long) {
  const list = [...new Set((urls || []).filter(GOTO_OK))].slice(0, 120), out = {};
  let i = 0;
  // At most 50 seconds in all (a slow Google could otherwise outlast the search page's own
  // 75-second limit, and the links already worked out would be lost with it). Breaking News
  // asks only for the few links on its news site and may take 100 seconds (Google's wait
  // pages grow a few seconds per link).
  const t0 = Date.now(), until = t0 + (long ? 100000 : 50000);
  const worker = async () => { while (i < list.length && Date.now() < until) { const u = list[i++]; const real = await gotoReal(u, until); if (/^https?:/i.test(real) && !GOTO_OK(real)) out[u] = real; } };
  await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(worker));
  return out;
}
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'rsGoto' || sender.id !== api.runtime.id) return false;
  gotoMany(msg.urls, !!msg.long).then(sendResponse).catch(() => sendResponse({}));
  return true;
});
// Messages from PageProof's own pages (never from websites).
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || sender.id !== api.runtime.id) return false;
  const jobs = {
    captureUrl: () => captureUrl(msg.url, sender.tab, msg.src === 'stolen' ? 'stolen' : 'link'),
    captureQueued: () => captureQueued(msg.url, sender.tab, { auto: '1', batch: String(msg.batch || ''), idx: String(msg.idx || 0), case: String(msg.caseNo || '').slice(0, 80), collector: String(msg.collector || '').slice(0, 80) }),
    ppSearchWin: async () => ({ windowId: await ppSearchWindowBg(), ownId: await ppOwnWindowBg() }),
    fcKeepWake: async () => { await keepAlive(!!msg.show, true); return { ok: true }; },
    fcBgStart: async () => { await keepAlive(false, true); return { ok: true }; },
    fcKeepStop: async () => ({ ok: true }),   // the window closes itself when Keep searching is turned off
    fcFiftyAlarm: async () => { await fiftySchedule(); return { ok: true }; },
    // Breaking News (2026-12-02): a quick PDF of an article, saved under Downloads › PageProof ›
    // Breaking News (the viewer checks the path), and a news photo for the portal fill box.
    bnProof: () => /^PageProof\/Breaking News\/[^]*\.pdf$/.test(String(msg.path || '')) && !String(msg.path).includes('..')
      ? captureQueued(msg.url, sender.tab, { bnpath: String(msg.path).slice(0, 240) }, true)
      : Promise.resolve({ ok: false, error: 'not a Breaking News file name' }),
    bnPic: () => bnPicData(msg.url),
    bnMorningAlarm: async () => { await bnSchedule(); return { ok: true }; },
  };
  const job = jobs[msg.type];
  if (!job) return false;
  job().catch(err => ({ ok: false, error: String((err && err.message) || err) })).then(sendResponse);
  return true;
});
if (api.notifications) {
  api.notifications.onClicked.addListener(id => {
    api.notifications.clear(id);
    // A search site wants a quick check in a big search: show that tab.
    if (id.startsWith('rsCaptcha:')) ppShowTab(+id.slice(10)).catch(() => {});
    if (id === 'fcAllow') api.tabs.create({ url: api.runtime.getURL('app.html#reconnect') });
    if (id === 'fcDrive') api.tabs.create({ url: api.runtime.getURL('app.html#keep') });
    if (id.startsWith('fcEngine:')) api.tabs.create({ url: api.runtime.getURL('app.html#health') });
    if (id.startsWith('btDone:')) api.tabs.create({ url: api.runtime.getURL('app.html#bigtest?id=' + encodeURIComponent(id.slice(7))) });
    if (id.startsWith('fwDone:')) api.tabs.create({ url: api.runtime.getURL('app.html#bigtest?test=' + encodeURIComponent(id.slice(7))) });
  });
}
