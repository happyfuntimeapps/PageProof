// 4.39 safety nets on Home (picks):
//  - Check-up after every update: about a minute after a new version first opens, PageProof
//    quietly checks the photo checker (built-in test), opening one Drive photo, saving to the
//    browser, the timestamp services and the three search sites' pages (opened, never searched).
//    Home then says "everything checked" or exactly what broke.
//  - A ticked photo folder that Drive can't find any more (renamed, moved or deleted).
//  - Photos that moved in Drive and kept their history.
//  - 4.42: new folders in Google Drive (new clients?) that aren't ticked.
// Loaded after app.js: it adds its lines to the top of Home's "What to do now" list.
(() => {
  const SITES = [['Google Lens', 'https://www.google.com/imghp?hl=en'], ['Yandex', 'https://yandex.com/images/'], ['Bing', 'https://www.bing.com/images']];
  const late = (p, ms, v) => Promise.race([p, new Promise(r => setTimeout(() => r(v), ms))]);
  let running = false;

  async function checkup() {
    if (running) return;
    running = true;
    const items = [];
    const add = (name, ok, note) => items.push([name, !!ok, note || '']);
    try {
      await api.storage.local.set({ ppCheckup: { ver: VERSION, running: Date.now() } });
      if (typeof render === 'function' && state.shown === 'home') render(true);
      // Saving to the browser.
      try {
        const v = String(Date.now());
        await api.storage.local.set({ ppCheckProbe: v });
        const back = (await api.storage.local.get('ppCheckProbe')).ppCheckProbe;
        await api.storage.local.remove('ppCheckProbe');
        add('Saving to the browser', back === v, back === v ? '' : 'What was saved did not come back');
      } catch (e) { add('Saving to the browser', false, PP_GUARD.clean(e.message || e)); }
      // One photo from Google Drive (only when the photos are connected).
      try {
        if ((await FC.drive()).done && (await FC.driveState(false)) === 'granted') {
          const ps = (await FC.DB.all('photos')).filter(p => !p.gone && !p.unreadable && !/\.(tiff?|heic|heif)$/i.test(p.name || ''));
          // Full check (2026-11-30): a photo moved or deleted in Drive since the last folder read
          // ("could not be found") is normal, not a broken Drive: up to 3 other photos are tried.
          let f = null;
          for (let k = 0; k < 3 && ps.length; k++) {
            const p = ps.splice(Math.floor(Math.random() * ps.length), 1)[0];
            f = await late(FC.fileFor(p).catch(e => ({ err: e })), 20000, { err: { message: 'Drive took over 20 seconds' } });
            if (!(f && f.err && (f.err.name === 'NotFoundError' || /could not be found/i.test(f.err.message || '')))) break;
          }
          if (f) add('Opening a photo from Google Drive', !f.err && f.size > 0, f.err ? PP_GUARD.clean(f.err.message || f.err) : '');
        }
      } catch (e) { add('Opening a photo from Google Drive', false, PP_GUARD.clean(e.message || e)); }
      // Trusted timestamps (only a random fingerprint is sent, as for every capture).
      try {
        if (typeof PP_TSA !== 'undefined') {
          const r = await PP_TSA.stampAll(crypto.getRandomValues(new Uint8Array(32)));
          const main = r.filter(t => !t.spare), bad = main.filter(t => t.error);
          add('Trusted timestamps', bad.length < main.length, main.length - bad.length + ' of ' + main.length + ' answered' + (bad.length ? ' (' + bad.map(t => t.service).join(', ') + ' did not)' : ''));
        }
      } catch (e) { add('Trusted timestamps', false, PP_GUARD.clean(e.message || e)); }
      // The search sites' pages load (nothing is searched).
      for (const [name, url] of SITES) {
        const r = await late(fetch(url, { cache: 'no-store' }).then(x => ({ ok: x.ok, s: x.status }), e => ({ ok: false, s: e.message })), 15000, { ok: false, s: 'no answer in 15 seconds' });
        add(name + ' page', r.ok, r.ok ? '' : 'Answered ' + r.s);
      }
      // The photo checker's built-in test (the longest part, about 30 seconds).
      try {
        if (typeof PP_SELFTEST !== 'undefined') {
          const t = await PP_SELFTEST.run();
          add('Photo checker test', t.right === t.n, t.right + ' of ' + t.n + ' right');
        }
      } catch (e) { add('Photo checker test', false, PP_GUARD.clean(e.message || e)); }
    } finally {
      running = false;
      const bad = items.filter(i => !i[1]);
      await api.storage.local.set({ ppCheckup: { ver: VERSION, at: Date.now(), items, ok: !bad.length, seen: false } }).catch(() => {});
      if (typeof PP_STATS !== 'undefined') { PP_STATS.add('checkup.runs'); if (bad.length) PP_STATS.add('checkup.bad'); }
      for (const b of bad) console.warn('PageProof check-up: ' + b[0] + ' failed', b[2]);
      if (typeof render === 'function' && state.shown === 'home') render(true);
    }
  }
  // Starts once per version, 20 seconds after Home first shows (so Home draws straight away).
  // Only after a real update (the "PageProof was updated" banner is still showing).
  async function maybeStart() {
    const { ppCheckup: c, ppSeenVersion: seen } = await api.storage.local.get(['ppCheckup', 'ppSeenVersion']);
    if (seen === VERSION) return;
    if (c && c.ver === VERSION && (c.at || (c.running && Date.now() - c.running < 10 * 60000))) return;
    setTimeout(() => {
      if (!navigator.locks) return checkup();
      navigator.locks.request('pp-checkup', { ifAvailable: true }, async l => { if (l) await checkup(); });
    }, 20000);
  }

  // Folders inside a ticked client that Google Drive can't open. Since 2026-12-10 (Ben) this shows
  // on Clients › Client folders, not on Home.
  async function unreadJob() {
      const un = (FC.unreadFolders ? await FC.unreadFolders() : []).filter(u => u.why !== 'long');
      if (un.length) {
        const WHY = { dot: 'its name ends in a dot or a space, which Windows can\'t open', long: 'its address is longer than Windows lets Chrome or Edge open (260 letters), and no extension can get around that', gone: 'it was moved or deleted while PageProof read it', other: 'Google Drive did not answer' };
        const whyAll = [...new Set(un.map(u => u.why))];
        // 2026-12-04 (Ben's screenshot): a too-long address is a limit of Windows and the browser
        // (Chrome and Edge don't use Windows' long path switch), so no extension can open it, not
        // even by going folder by folder. The line now says how far over it is and which folder
        // name on the way is the longest, so the team knows the smallest change that fixes it.
        const longs = un.filter(u => u.why === 'long'), fix = [];
        if (longs.length === 1 && longs[0].len) {
          const parts = longs[0].rel.split('/'), top = parts.reduce((a, b) => (b.length > a.length ? b : a), '');
          fix.push('Its address is about ' + longs[0].len + ' letters long (Windows allows 260, with the photo\'s file name). The longest folder name on the way is "' + esc(top.length > 60 ? top.slice(0, 57) + '…' : top) + '" (' + top.length + ' letters): making that name shorter, or moving the folder up one level, fixes it');
        } else if (longs.length) fix.push('Making the longest folder name on the way shorter, or moving the folder up one level, fixes it');
        if (un.some(u => u.why === 'dot')) fix.push('Remove the dot or space at the end of the folder name');
        return { lvl: 'warn', id: 'jobUnread', icon: 'files', title: un.length === 1 ? 'Google Drive can\'t open one folder' : 'Google Drive can\'t open ' + un.length + ' folders',
          sub: esc(un.slice(0, 3).map(u => u.rel.split('/').slice(-2).join(' › ')).join(', ')) + (un.length > 3 ? ' and more' : '') + '. ' + (whyAll.length === 1 ? 'Why: ' + WHY[whyAll[0]] : 'Why: ' + whyAll.map(w => WHY[w]).join('; or ')) + '. ' + (un.length === 1 ? 'Its photos are' : 'Their photos are') + ' not searched. ' + (fix.length ? fix.join('. ') + '; the next folder check picks it up.' : 'Fix it in Google Drive; the next folder check picks it up.'),
          btn: { href: '#clients', label: 'Clients and photos' } };
      }
      return null;
  }
  const jobs = async () => {
    const out = [];
    try {
      const c = (await api.storage.local.get('ppCheckup')).ppCheckup;
      if (c && c.ver === VERSION) {
        if (!c.at) out.push({ lvl: 'info', id: 'checkupRun', icon: 'check', title: 'Checking the new version', sub: 'About a minute: the photo checker, Google Drive, saving, timestamps and the search sites.' });
        else if (!c.ok && !c.seen) out.push({ lvl: 'bad', id: 'checkupBad', title: 'Updated to ' + VERSION + ', but ' + (c.items.filter(i => !i[1]).length === 1 ? 'one thing' : c.items.filter(i => !i[1]).length + ' things') + ' did not work',
          sub: c.items.filter(i => !i[1]).map(i => esc(i[0]) + (i[2] ? ' (' + esc(i[2]) + ')' : '')).join(' · ') + '. Save stats for Claude (Settings › Health › Stats) to get it fixed.',
          btn: { act: 'checkupagain', label: 'Check again', main: 1 }, btn2: { act: 'checkupseen', label: 'OK' } });
        else if (!c.seen) out.push({ lvl: 'info', id: 'checkupOk', icon: 'check', title: 'Updated to ' + VERSION + ': everything checked', sub: c.items.map(i => esc(i[0])).join(' · '), btn2: { act: 'checkupseen', label: 'OK' } });
      }
      const miss = await FC.missingPicks();
      if (miss.length) out.push({ lvl: 'bad', id: 'jobMissing', title: miss.length === 1 ? 'A photo folder you ticked can\'t be found in Google Drive' : miss.length + ' photo folders you ticked can\'t be found in Google Drive',
        sub: esc(miss.slice(0, 3).map(m => m.rel.split('/').pop()).join(', ')) + (miss.length > 3 ? ' and more' : '') + '. Renamed or moved? Pick it again so its photos keep being searched.', btn: { href: '#folders', label: 'Find it', main: 1 } });
      // Full check (2026-11-30): folders inside a ticked client that Google Drive can't open. Their
      // photos are left out of searches until the folder is renamed or moved up.
      // 2026-12-09 (Ben): folders whose address is too long are left out on purpose (the names
      // can't change: another program uses them). They are listed at the bottom of the client's
      // own page instead of a warning on Home every day.
      const uj = await unreadJob(); if (uj) out.push(uj);
      // 4.42: new client folders in Google Drive that nobody ticked yet.
      const nf = await FC.newFolders();
      if (nf.length) out.push({ lvl: 'info', id: 'jobNewFolders', icon: 'files', title: nf.length === 1 ? 'A new folder appeared in Google Drive' : nf.length + ' new folders appeared in Google Drive',
        // 2026-12-04: the folder's own name first. It used to show only the client ID from the
        // folder's client_info.txt, so a folder showed as just "116.".
        sub: esc(nf.slice(0, 3).map(f => { const n = f.rel.split('/').pop(); return f.id && f.id !== n ? n + ' (client ID ' + f.id + ')' : n; }).join(', '))
          + (nf.some(f => /[. ]$/.test(f.rel.split('/').pop())) ? ' (a name that ends in a dot or a space can\'t be opened on Windows: remove it in Google Drive)' : '') + (nf.length > 3 ? ' and more' : '') + '. New clients? Tick them so their photos are searched.', btn: { href: '#folders', label: 'Look at them', main: 1 }, btn2: { act: 'newfoldersseen', label: 'Not clients' } });
      const mv = await FC.movedNote();
      if (mv && !mv.seen && Date.now() - Date.parse(mv.at) < 7 * 864e5) out.push({ lvl: 'info', id: 'jobMoved', icon: 'check', title: mv.n.toLocaleString() + (mv.n === 1 ? ' photo was' : ' photos were') + ' moved or renamed in Google Drive',
        sub: 'PageProof recognised ' + (mv.n === 1 ? 'it' : 'them') + ', so their copies, answers and search dates were kept.', btn2: { act: 'movedseen', label: 'OK' } });
    } catch (e) { console.warn('PageProof check-up lines:', e); }
    return out;
  };

  const before = homeFinds;
  // eslint-disable-next-line no-global-assign
  homeFinds = async function () {
    const r = await before.apply(this, arguments);
    const extra = await jobs();
    const okAt = r.jobs.findIndex(j => j.lvl === 'ok'), rest = okAt < 0 ? r.jobs : r.jobs.slice(0, okAt), oks = okAt < 0 ? [] : r.jobs.slice(okAt);
    r.jobs = extra.filter(j => j.lvl === 'bad').concat(rest, extra.filter(j => j.lvl !== 'bad'), oks);
    return r;
  };
  const after = V.home.after;
  V.home.after = async function () { if (after) await after.apply(this, arguments); maybeStart().catch(() => {}); };

  Object.assign(ACTS, {
    checkupseen: async () => { const c = (await api.storage.local.get('ppCheckup')).ppCheckup; if (c) await api.storage.local.set({ ppCheckup: { ...c, seen: true } }); render(true); },
    checkupagain: async () => { await api.storage.local.remove('ppCheckup'); toast('Checking again. It takes about a minute.'); checkup(); },
    newfoldersseen: async () => { await FC.newFoldersSeen(); render(true); },
    movedseen: async () => { const m = await FC.movedNote(); if (m) await FC.meta.set('movedNote', { ...m, seen: true }); render(true); },
  });
  globalThis.PP_CHECKUP = { run: checkup, unreadJob };
})();
