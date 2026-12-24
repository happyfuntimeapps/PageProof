// Clients › Skipped photos in the calm look (step 13): app.html#skipped
// Four reason cards (click one to filter), a command bar, client folds, tick boxes with a floating
// bar and a panel per photo. Everything here only reads: nothing in Google Drive is ever changed.
// "Take off this list" removes the row from PageProof's own list, never the file.
const SKI = (() => {
  const s = (p, z = 16) => `<svg viewBox="0 0 16 16" width="${z}" height="${z}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  return {
    retry: s('<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M13 2.5v3h-3"/>'),
    type: s('<path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.5 1.8V5h3"/><path d="m6.2 8.2 3.6 3.6M9.8 8.2l-3.6 3.6"/>'),
    gone: s('<path d="M4 1.8h5.5L12.5 5v9.2H4z" stroke-dasharray="2 1.6"/><path d="M7 9.2a1.4 1.4 0 1 1 1.8 1.3c-.5.2-.8.5-.8 1v.3M8 13.2v.1"/>'),
    empty: s('<path d="M4 1.8h5.5L12.5 5v9.2H4z"/><path d="M9.5 1.8V5h3"/><circle cx="8.2" cy="10" r="2"/>'),
    broken: s('<rect x="2" y="3" width="12" height="10" rx="1.2"/><path d="m2.5 11 3.2-3.2 2 2M9 3l-1.5 3.2L10 8l-1.6 5"/>'),
    dl: s('<path d="M8 2v8.5M4.5 7 8 10.5 11.5 7M2.5 13.5h11"/>'),
    copy: s('<rect x="5" y="5" width="8.5" height="9" rx="1"/><path d="M3 11V3a1 1 0 0 1 1-1h6"/>'),
    folder: s('<path d="M1.8 4a1 1 0 0 1 1-1h3.4l1.4 1.6h5.6a1 1 0 0 1 1 1v6.9a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1z"/>'),
    hide: s('<path d="M2 2l12 12M6.6 6.7a2 2 0 0 0 2.7 2.7M4.2 4.4C2.9 5.3 2 6.6 1.6 8c1 3 3.6 4.8 6.4 4.8 1.2 0 2.4-.3 3.4-1M8 3.2c2.8 0 5.4 1.8 6.4 4.8-.3.9-.8 1.7-1.4 2.4"/>'),
    check: s('<path d="m3 8.5 3.2 3L13 4.5"/>'),
    chev: s('<path d="m6 3.5 4.5 4.5L6 12.5"/>', 14),
    down: s('<path d="m3.5 6 4.5 4.5L12.5 6"/>', 14),
    lock: s('<rect x="3.5" y="7" width="9" height="7" rx="1"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>', 14),
    x: s('<path d="M4 4l8 8M12 4l-8 8"/>'),
  };
})();
// The four reasons, in plain words. b = can be tried again.
const SK_KIND = {
  type: { n: 'TIFF or HEIC', c: KC.purple, i: SKI.type, t: 'Too big, or an unusual kind, for PageProof to read, so they are left out of searching. Nothing in Drive is changed.', low: 'TIFF or HEIC' },
  gone: { n: 'Moved or deleted', c: KC.red, i: SKI.gone, t: 'PageProof looked in that Drive folder and it is not there. It was moved, renamed or deleted.', b: 1, low: 'moved or deleted' },
  blocked: { n: 'Can\'t be reached', c: KC.blue, i: SKI.lock.replace(/width="14" height="14"/, 'width="16" height="16"'), t: 'Google Drive shows it, but the browser can\'t open it. Usually its folder address is over 260 letters.', b: 1, low: 'can\'t be reached' },
  empty: { n: 'Empty file', c: KC.amber, i: SKI.empty, t: '0 bytes. Google Drive may still have been uploading it.', b: 1, low: 'empty' },
  broken: { n: 'Won\'t open', c: KC.grey, i: SKI.broken, t: 'Would not open as a picture. Damaged, or not really a photo.', b: 1, low: 'won\'t open' },
};
const SK_STEPS = {
  type: [['Nothing to do.', 'PageProof reads most TIFF and HEIC photos by itself. This one is too big or an unusual kind, so it is left out.'], ['The client\'s other photos are searched as usual.', 'Only this file is left out.'], ['Don\'t want to see it here?', 'Take it off this list. The file stays where it is.']],
  gone: [['Look in the client\'s folder.', 'It may have been renamed or moved to another folder. If it is back, PageProof sees that by itself: it looks again every work day.'], ['Found it somewhere else?', 'PageProof picks it up on its next look for new photos, under its new name.'], ['Gone for good?', 'Take it off this list so it stops showing.']],
  blocked: [['Look at the folder names.', 'Windows can\'t open a file when all its folder names and its own name together are over 260 letters.'], ['Use a short drive letter.', 'On Windows, follow the two steps in the blue bar on this page. No folder has to be renamed. Or shorten a long folder name in Drive.'], ['Names are short?', 'Press Try again now. Drive may have been busy.']],
  empty: [['Wait for Google Drive.', 'A file that is still uploading shows as empty for a while.'], ['Try again.', 'Once Drive has the whole file it opens and goes to the line.'], ['Still empty after a day?', 'The upload failed. Whoever added it can upload it again.']],
  broken: [['Open the file yourself.', 'If your computer can\'t open it either, the file is damaged.'], ['Opens fine for you?', 'Press Try again now. Drive may have been busy.'], ['Not really a photo?', 'Take it off this list so it stops showing.']],
};
Object.assign(state, { skF: '', skQ: '', skGroup: 'client', skSort: 'new', skOpen: null, skAll: {}, skSel: [], skPan: '', skClient: '' });
const skExt = n => (/\.([a-z0-9]+)$/i.exec(n || '') || [0, '?'])[1].toUpperCase().replace('JPEG', 'JPG').replace('TIFF', 'TIF').slice(0, 4);
const skFolder = (id, all) => String(id).replace(/^d:\+?/, '').split('/').slice(all ? 0 : 1, -1).join(' › ');
const skAgo = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); if (isNaN(m)) return ''; if (m < 2) return 'Just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; const d = Math.round(h / 24); if (d === 1) return 'Yesterday'; if (d < 14) return d + ' days ago'; if (d < 60) return Math.round(d / 7) + ' weeks ago'; return Math.round(d / 30) + ' months ago'; };
const skDay = (iso, add = 0) => { const t = Date.parse(iso); return isNaN(t) ? '' : new Date(t + add * 864e5).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }); };
const skWhy = (k, n) => `<span class="skrs" style="--c:${SK_KIND[k].c}"><i></i>${n == null ? SK_KIND[k].n : n + ' ' + SK_KIND[k].low}</span>`;
// The rows on screen: reason card, client chip and the find box all narrow the list.
function skRows(all) {
  const q = state.skQ.trim().toLowerCase();
  const rows = all.filter(x => SK_KIND[x[3]] && (!state.skF || x[3] === state.skF) && (!state.skClient || (x[2] || '') === state.skClient)
    && (!q || (x[1] + ' ' + x[2] + ' ' + skFolder(x[0], 1)).toLowerCase().includes(q)));
  const by = { new: (a, b) => String(b[4]).localeCompare(String(a[4])), old: (a, b) => String(a[4]).localeCompare(String(b[4])), name: (a, b) => String(a[1]).localeCompare(String(b[1])) }[state.skSort];
  return rows.sort(by);
}
function skPanel(x) {
  const o = SK_KIND[x[3]];
  return `<aside class="cpanel skpanel" id="skipPanel" aria-label="${esc(x[1])}"><div class="cph"><span class="skft big" style="--c:${o.c}">${esc(skExt(x[1]))}</span><span class="kn1"><b title="${esc(x[1])}">${esc(x[1])}</b><span>${esc(x[2] || 'Client unknown')}</span></span><span class="sp"></span><button class="kx" data-act="skpan" data-v="" aria-label="Close" title="Close">✕</button></div>
    <div class="skwhy" style="--c:${o.c}">${kSq(o.c, o.i, 36)}<div><b>${o.n}</b><span>${o.t}</span></div></div>
    <div class="kh3">What to do</div>
    <ol class="sksteps">${SK_STEPS[x[3]].map(([b, t]) => `<li><b>${b}</b><span>${t}</span></li>`).join('')}</ol>
    <div class="kh3">Details</div>
    <div class="skdl" id="skipFacts"><span>Client</span><b>${esc(x[2] || 'Client unknown')}</b><span>Folder</span><b>${esc(skFolder(x[0], 1))}</b><span>Skipped</span><b>${esc(skDay(x[4]))} · ${esc(skAgo(x[4]).toLowerCase())}</b><span>Next try by itself</span><b>${x[3] === 'gone' || x[3] === 'blocked' ? 'Every work day' : o.b ? esc(skDay(x[4], 90)) : 'Not tried again'}</b></div>
    <div class="skpb">${o.b ? `<button class="btn kbtn primary" data-act="skretry" data-v="${esc(x[0])}">${SKI.retry}Try again now</button>` : ''}<button class="btn kbtn" data-act="skpath" data-v="${esc(x[0])}">${SKI.copy}Copy folder path</button><button class="btn kbtn" data-act="skoff" data-v="${esc(x[0])}">${SKI.hide}Take off this list</button></div></aside>`;
}
// 2026-12-24: the short drive letter (S:), a second way in for photos with too long an address.
const SK_DOOR = 'https://github.com/happyfuntimeapps/downloads/raw/main/PageProof-short-drive.cmd';
async function skDoor(n) {
  if (!PP_OS.win) return '';
  const st = await FC.doorState();
  if (!n && (st === 'none' || st === 'granted')) return '';
  const box = (color, title, text, btns) => `<div class="kbar info" id="skipDoor" data-state="${st}" role="status">${kSq(color, SKI.folder, 28)}<div><b>${title}</b><span>${text}</span></div><span class="sp"></span>${btns}</div>`;
  const connect = '<button class="btn kbtn primary" data-act="skdoor">Connect the short drive letter</button>', get = '<button class="btn kbtn" data-act="skdoorget">1. Get the file</button>';
  if (st === 'prompt') return box(KC.amber, 'The short drive letter needs one click', 'Your browser asks again after a restart. Press Allow, then choose "Allow on every visit".', '<button class="btn kbtn primary" data-act="skdoorok">Allow</button>');
  if (st === 'missing') return box(KC.amber, 'The short drive letter isn\'t there right now', 'Double-click PageProof-short-drive.cmd again, or restart the computer. Photos with a long address wait until then.', get.replace('1. ', ''));
  if (st === 'granted') return box(KC.blue, 'Still too long, even with the short drive letter', 'A second letter, for just the shared drive with your client folders, makes the address shorter still. <b>1.</b> Get the file, double-click it and type the number of that shared drive. <b>2.</b> Press Connect and pick the new letter it names.', get + connect.replace('Connect the short', '2. Connect the new') + '<button class="klink" data-act="skdoorno">Stop using short letters</button>');
  return box(KC.blue, 'Read these without renaming any folder', 'A short drive letter (like S:) makes the address shorter. Nothing in Google Drive changes. <b>1.</b> Get the file, double-click it and type the number of the shared drive with your client folders. <b>2.</b> Press Connect and pick the new letter it names, like S:.', get + connect.replace('Connect the', '2. Connect the'));
}
V.skipped = async () => {
  const all = (await FC.skippedShown()).filter(x => SK_KIND[x[3]]);
  if (!routeArg('client')) state.skArg = '';
  if (routeArg('client') && state.skArg !== routeArg('client')) { state.skArg = state.skClient = routeArg('client'); state.skF = ''; state.skQ = ''; }
  const kinds = {}; for (const x of all) kinds[x[3]] = (kinds[x[3]] || 0) + 1;
  if (state.skF && !kinds[state.skF]) state.skF = '';
  if (state.skClient && !all.some(x => (x[2] || '') === state.skClient)) state.skClient = '';
  const rows = skRows(all), ids = new Set(all.map(x => x[0]));
  state.skSel = state.skSel.filter(id => ids.has(id));
  if (!ids.has(state.skPan)) state.skPan = '';
  const canRetry = rows.filter(x => SK_KIND[x[3]].b).length;
  const pri = new Set((await FC.DB.all('clients')).filter(c => c.priority).map(c => c.name));
  const flat = state.skGroup === 'none';

  const card = k => { const o = SK_KIND[k], n = kinds[k] || 0;
    if (k === 'type' && !n) return `<div class="skc ok" id="skipCard-type">${kSq(KC.green, SKI.check, 40)}<span class="skcm"><b>TIFF and HEIC</b><span class="skct">PageProof reads these itself. Read only: nothing in Drive changes and no copy is saved.</span></span><span class="skcn ok">${SKI.check}</span></div>`;
    return `<button class="skc${state.skF === k ? ' on' : ''}${n ? '' : ' zero'}" id="skipCard-${k}" data-act="skfilter" data-v="${k}" aria-pressed="${state.skF === k}"${n ? '' : ' disabled'}>${kSq(o.c, o.i, 40)}<span class="skcm"><b>${o.n}</b><span class="skct">${o.t}</span><span class="skcb">${!n ? '<span class="kfaint">None right now</span>' : o.b ? `<span class="btn kbtn sm" role="button" tabindex="0" data-act="skretrykind" data-v="${k}">${SKI.retry}Try these again</span>` : '<span class="kfaint">Left out of searches</span>'}</span></span><span class="skcn num">${n.toLocaleString()}</span></button>`; };
  const cards = `<div class="skcards${kinds.blocked ? ' five' : ''}" id="skipCards">${Object.keys(SK_KIND).filter(k => k !== 'blocked' || kinds.blocked).map(card).join('')}</div>`;

  const chip = (t, act) => `<span class="skfil">${esc(t)} <button class="kx" data-act="${act}" data-v="" aria-label="Clear ${esc(t)}" title="Clear">✕</button></span>`;
  const cmd = `<div class="clcmd skcmd" id="skipCmd"><label class="ksearch">${KI.search}<input type="search" id="skQ" placeholder="Find a photo, folder or client" aria-label="Find a photo, folder or client" value="${esc(state.skQ)}"></label>
    ${state.skF ? chip(SK_KIND[state.skF].n, 'skfilter') : ''}${state.skClient ? chip(state.skClient, 'skclient') : ''}${!state.skF && !state.skClient ? `<span class="kfaint skall">All reasons · <b class="num">${all.length.toLocaleString()}</b> ${all.length === 1 ? 'photo' : 'photos'}</span>` : ''}
    <span class="sp"></span>
    <label class="ksort"><select data-act="skgroup" aria-label="Group">${[['client', 'Group: By client'], ['none', 'Group: None']].map(([k, l]) => `<option value="${k}" ${state.skGroup === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="ksort"><select data-act="sksort" aria-label="Sort">${[['new', 'Newest first'], ['old', 'Oldest first'], ['name', 'File name A to Z']].map(([k, l]) => `<option value="${k}" ${state.skSort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <button class="clcb" data-act="skcsv" title="Save this list as a spreadsheet file (CSV) in your Downloads folder">${SKI.dl}<span>Download list</span></button>
    ${canRetry ? `<button class="clcb accb" id="skipRetryAll" data-act="skretryall">${SKI.retry}<span>Try all ${canRetry.toLocaleString()} again</span></button>` : ''}</div>`;

  const tick = x => !SK_KIND[x[3]].b ? `<span class="skck lock" title="Left out of searches. PageProof can't read this file.">${SKI.lock}</span>`
    : `<input type="checkbox" class="skpick" data-act="skpick" data-v="${esc(x[0])}" ${state.skSel.includes(x[0]) ? 'checked' : ''} aria-label="Pick ${esc(x[1])}">`;
  const prow = x => { const o = SK_KIND[x[3]], f = skFolder(x[0]);
    return `<div class="skr${state.skPan === x[0] ? ' sel' : ''}${state.skSel.includes(x[0]) ? ' tk' : ''}${flat ? ' flat' : ''}" data-act="skpan" data-v="${esc(x[0])}" data-id="${esc(x[0])}" data-kind="${x[3]}">${tick(x)}<span class="skft" style="--c:${o.c}">${esc(skExt(x[1]))}</span>
      <span class="kn1"><b title="${esc(x[1])}">${esc(x[1])}</b><span title="${esc(f)}">${SKI.folder} ${esc(f || 'Top of the client folder')}</span></span>
      ${flat ? `<span class="skcl">${x[2] ? kAv(x[2]) : '<span class="kav unk">?</span>'}<span>${esc(x[2] || 'Client unknown')}</span></span>` : ''}
      ${skWhy(x[3])}<span class="skwh" title="${esc(fmtDate(x[4]))}">${esc(skAgo(x[4]))}</span>
      <span class="skra">${o.b ? `<button class="klink" data-act="skretry" data-v="${esc(x[0])}">${SKI.retry}Try again</button>` : '<span class="kfaint">Left out</span>'}</span>${SKI.chev}</div>`; };
  const hd = `<div class="skhd${flat ? ' flat' : ''}"><span></span><span></span><span>Photo and folder</span>${flat ? '<span>Client</span>' : ''}<span>Why</span><span>Skipped</span><span></span><span></span></div>`;

  let list;
  if (!rows.length) list = `<section class="card sklist" id="skipList"><p class="kmuted" id="skipNone" style="padding:28px 0;text-align:center;margin:0">Nothing here matches. <button class="klink" data-act="skclear">Show all skipped photos</button></p></section>`;
  else if (flat) { const shown = rows.slice(0, state.skMore);
    list = `<section class="card sklist" id="skipList">${hd}${shown.map(prow).join('')}${rows.length > shown.length ? `<div class="skmore"><button class="btn kbtn" data-act="skmore">Show ${Math.min(200, rows.length - shown.length)} more</button></div>` : ''}</section>`;
  } else {
    const by = new Map(); for (const x of rows) { const k = x[2] || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
    const groups = [...by.entries()].sort((a, b) => (pri.has(b[0]) - pri.has(a[0])) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
    if (!state.skOpen) state.skOpen = Object.fromEntries(groups.slice(0, 2).map(g => [g[0], 1]));
    const panC = state.skPan ? (all.find(x => x[0] === state.skPan) || [])[2] || '' : null;
    list = `<section class="card sklist" id="skipList">${groups.map(([c, xs]) => { const op = !!state.skOpen[c] || panC === c || !!state.skClient || !!state.skQ.trim() || groups.length === 1;
      const kc = {}; for (const x of xs) kc[x[3]] = (kc[x[3]] || 0) + 1; const rt = xs.filter(x => SK_KIND[x[3]].b).length, n = state.skAll[c] ? xs.length : 6;
      return `<div class="skg${op ? ' open' : ''}" data-client="${esc(c)}"><div class="skgh" data-act="skfold" data-v="${esc(c)}" role="button" tabindex="0" aria-expanded="${op}"><span class="skgc">${op ? SKI.down : SKI.chev}</span>${c ? kAv(c).replace('class="kav"', 'class="kav big"') : '<span class="kav big unk">?</span>'}<span class="kn1"><b>${pri.has(c) ? '<span class="skstar" title="Priority client">★</span> ' : ''}${esc(c || 'Client unknown')}</b></span>
        <span class="skgk">${Object.keys(SK_KIND).filter(k => kc[k]).map(k => skWhy(k, kc[k])).join('')}</span>
        <span class="skgn num">${plural(xs.length, 'photo')}</span><span class="skgb">${rt ? `<button class="klink" data-act="skretryclient" data-v="${esc(c)}">${SKI.retry}Try ${rt.toLocaleString()} again</button>` : ''}</span></div>
        ${op ? `<div class="skgb2">${hd}${xs.slice(0, n).map(prow).join('')}${xs.length > n ? `<div class="skmore"><button class="klink" data-act="skallof" data-v="${esc(c)}">Show all ${xs.length.toLocaleString()} from this client</button></div>` : ''}</div>` : ''}</div>`; }).join('')}</section>`;
  }
  const nSel = state.skSel.length;
  const bar = nSel ? `<div class="clfloat" id="skipBulk"><b>${nSel} picked</b><span class="clsep"></span>${clBtn(SKI.retry, 'Try again', 'skbulk', 'retry', 'accb')}${clBtn(SKI.copy, 'Copy folder paths', 'skbulk', 'paths')}${clBtn(SKI.hide, 'Take off this list', 'skbulk', 'off')}<span class="clsep"></span>${clBtn(SKI.x, 'Clear', 'skbulk', 'clear')}</div>` : '';
  const foot = `<p class="kfoot skfoot" id="skipFoot">${KI.clock}<span>PageProof looks for moved photos again every work day. Empty and won't-open photos are tried again 3 months after they were skipped. Showing ${rows.length.toLocaleString()} of ${all.length.toLocaleString()}${all.length >= 5000 ? ' (the newest 5,000 are kept)' : ''}.</span></p>`;
  const none = `<section class="card ppempty skempty" id="skipEmpty">${kSq(KC.green, SKI.check, 64)}<h2>No skipped photos</h2><p class="kmuted">Every photo PageProof has tried so far could be opened and searched.</p><div class="skel">${Object.keys(SK_KIND).filter(k => k !== 'blocked').map(k => skWhy(k, 0)).join('')}</div></section>`;
  const pan = state.skPan ? all.find(x => x[0] === state.skPan) : null, panel = pan ? skPanel(pan) : '';
  document.body.classList.toggle('cpopen', !!panel);
  return head('Clients', 'Skipped photos', '') + (await driveBanner()) + `<div class="rvn kpn crn skn${panel ? ' withpanel' : ''}">${all.length ? cards + (await skDoor(kinds.blocked || 0)) + cmd + list + foot : none}</div>${bar}${panel}`;
};
V.skipped.guard = async () => ((await FC.drive()).done ? null : 'connect');
V.skipped.after = () => { clKeepFocus('skQ', v => { state.skQ = v; state.skMore = 100; }); };
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || state.shown !== 'skipped' || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target || {}).tagName || '')) return;
  if (state.skPan) { state.skPan = ''; render(true); }
});
// Try again, with a plain message. ids = null means every row that can be tried again.
async function skRetry(ids) {
  const all = await FC.skipped(), can = new Set(all.filter(x => SK_KIND[x[3]] && SK_KIND[x[3]].b).map(x => x[0]));
  const want = (ids || [...can]).filter(id => can.has(id));
  const n = want.length ? await FC.retrySkipped(want) : 0;
  state.skSel = state.skSel.filter(id => !want.includes(id));
  if (want.includes(state.skPan)) state.skPan = '';
  toast(n ? plural(n, 'photo goes', 'photos go') + ' to the front of the line.' : 'Nothing to try again.');
  render(true);
}
// Take off this list: only PageProof's own list changes. Undo puts the rows back.
async function skOff(ids) {
  const gone = await FC.skipTakeOff(ids);
  state.skSel = state.skSel.filter(id => !ids.includes(id));
  if (ids.includes(state.skPan)) state.skPan = '';
  if (gone.length) {
    HIST.push({ label: plural(gone.length, 'photo') + ' taken off the skipped list', undo: async () => { await FC.skipPutBack(gone); } });
    toastUndo(plural(gone.length, 'photo') + ' taken off this list. The ' + (gone.length === 1 ? 'file is' : 'files are') + ' not touched.');
  }
  render(true);
}
Object.assign(ACTS, {
  // Saved with the browser's own download: a plain link shows a .cmd file as text in a tab.
  skdoorget: async () => {
    try { await api.downloads.download({ url: SK_DOOR, filename: 'PageProof-short-drive.cmd', conflictAction: 'overwrite', saveAs: false }); toast('Saved to Downloads: PageProof-short-drive.cmd. If the browser warns about it, press Keep, then double-click it.'); }
    catch (e) { toast('The file could not be downloaded: ' + ((e && e.message) || e)); }
  },
  skdoor: async () => {
    let r;
    try { r = await FC.pickDoor(); } catch (e) { if (e && e.name === 'AbortError') return; toast('The browser would not open that folder: ' + ((e && e.message) || e)); return; }
    if (r.error === 'same') toast('That is the photos folder you already use. Pick the short drive, like S:.');
    else if (r.error) toast('That folder doesn\'t hold your client folders. Pick the short drive itself, like S:.');
    else toast('Connected. ' + (r.n ? plural(r.n, 'photo goes', 'photos go') + ' to the front of the line.' : 'Photos with a long address are read through it from now on.'));
    render(true);
  },
  skdoorok: async () => { const ok = await FC.doorAllow().catch(() => false); toast(ok ? 'Allowed.' : 'Not allowed. Photos with a long address wait.'); render(true); },
  skdoorno: async () => { await FC.dropDoor(); toast('Short letters are not used any more.'); render(true); },
  cskip: v => { state.skArg = ''; location.hash = 'skipped?client=' + encodeURIComponent(v); },
  skfilter: v => { state.skF = state.skF === v ? '' : v; state.skMore = 100; render(true); },
  skclient: () => { state.skClient = ''; render(true); },
  skclear: () => { state.skF = ''; state.skClient = ''; state.skQ = ''; render(true); },
  skgroup: (v, el) => { state.skGroup = el.value; state.skMore = 100; render(true); },
  sksort: (v, el) => { state.skSort = el.value; render(true); },
  skfold: v => { state.skOpen = state.skOpen || {}; if (state.skOpen[v]) delete state.skOpen[v]; else state.skOpen[v] = 1; render(true); },
  skallof: v => { state.skAll[v] = 1; render(true); },
  skmore: () => { state.skMore += 200; render(true); },
  skpick: (v, el) => { state.skSel = el.checked ? [...new Set([...state.skSel, v])] : state.skSel.filter(x => x !== v); render(true); },
  skpan: v => { state.skPan = state.skPan === v ? '' : v; render(true); },
  skretry: v => skRetry(v ? [v] : null),
  skretryall: async () => skRetry(skRows(await FC.skipped()).map(x => x[0])),
  skretrykind: async v => skRetry((await FC.skipped()).filter(x => x[3] === v).map(x => x[0])),
  skretryclient: async v => skRetry(skRows(await FC.skipped()).filter(x => (x[2] || '') === v).map(x => x[0])),
  skoff: v => skOff([v]),
  skpath: v => ntCopy(String(v).replace(/^d:\+?/, '').split('/').slice(0, -1).join('/'), 'Folder path copied'),
  skbulk: async v => {
    const ids = [...state.skSel];
    if (v === 'clear') { state.skSel = []; return render(true); }
    if (v === 'retry') return skRetry(ids);
    if (v === 'off') return skOff(ids);
    if (v === 'paths') return ntCopy([...new Set(ids.map(id => String(id).replace(/^d:\+?/, '').split('/').slice(0, -1).join('/')))].join('\n'), plural(ids.length, 'folder path') + ' copied');
  },
  skcsv: async () => {
    const rows = skRows(await FC.skipped());
    const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
    const lines = [['Photo', 'Client', 'Folder', 'Why', 'Skipped'], ...rows.map(x => [x[1], x[2] || 'Client unknown', skFolder(x[0], 1), SK_KIND[x[3]].n, String(x[4]).slice(0, 10)])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'PageProof_skipped-photos_' + RS_UTIL.today() + '.csv';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(plural(rows.length, 'row') + ' saved to your Downloads folder.');
  },
});
