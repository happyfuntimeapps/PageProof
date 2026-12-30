// Copies found › Video search › Their videos (Ben's picks 10, 11, 12 and 14, 2026-12-30): add a client's
// video by its link or by dropping the file in, tick the stills, search with them. The work is
// PP_CLIPS in pp-clips.js. Also the two pictures side by side in Results.
Object.assign(VS, { vmore: 20, adding: '', bad: null });
// The still that found a page best: { k, clip, s, v, pct, img, t }.
function vsHit(x) {
  const l = Object.entries(x.pics || {}).map(([k, p]) => ({ clip: k.split(':')[0], s: k.split(':')[1], ...p }));
  return l.sort((a, b) => (b.v === 'same') - (a.v === 'same') || b.pct - a.pct)[0] || null;
}
const VS_CLIPS = new Map();                                // client -> its videos, read once for each drawing
async function vsClipsOf(ids) { for (const id of ids) VS_CLIPS.set(id, await PP_CLIPS.list(id)); }
const vsWhere = h => h.s === 'cover' ? 'the cover' : h.t != null ? 'the still at ' + PP_CLIPS.clock(h.t) : 'a still';
function vsPair(x, c, h) {
  const v = (VS_CLIPS.get(c.id) || []).find(q => q.id === h.clip), s = v && v.stills.find(q => q.s === h.s), ok = /^(https?:|data:image\/)/.test(h.img || '');
  const cap = h.s === 'cover' ? 'Client, cover' : h.t != null ? 'Client, ' + PP_CLIPS.clock(h.t) : 'Client';
  return `<div class="vs-pair"><figure>${s ? `<img src="${esc(s.th)}" alt="Still of your client's video">` : '<span class="vs-pic">Not kept</span>'}<figcaption>${cap}</figcaption></figure>
    <figure><a href="${safeUrl(x.url)}" target="_blank" rel="noreferrer">${ok ? `<img src="${esc(h.img)}" alt="Picture on their page" loading="lazy" referrerpolicy="no-referrer">` : '<span class="vs-pic">No picture</span>'}</a><figcaption>Their page</figcaption></figure></div>`;
}
function vsFoundBy(x, h) {
  const all = Object.values(x.pics || {}), cover = Object.keys(x.pics || {}).some(k => k.endsWith(':cover'));
  return `Found by ${vsWhere(h)}${all.length > 1 ? ` and ${plural(all.length - 1, 'more picture')}` : ''}.${h.k !== 'own' && !cover ? ' The cover did not find this page.' : ''}`;
}

const VS_WHYNOT = { dark: 'Too dark or too plain', blurry: 'Blurry', face: 'Mostly a person, which finds little' };
async function vsVideos(list) {
  const c = list.find(x => x.id === VS.cl) || list[0]; VS.cl = c.id;
  const every = await PP_CLIPS.list(c.id), l = every.filter(v => !vsWaits(v)), wait = every.filter(vsWaits).sort((a, b) => (b.pub || b.at) - (a.pub || a.at)), jobs = new Map(), R = Object.values((await PP_VIDEO.results(c.id)).items), P = {};
  for (const x of R) for (const [k, p] of Object.entries(x.pics || {})) if (x.st !== 'removed') { const o = P[k.split(':')[0]] || (P[k.split(':')[0]] = { same: new Set(), maybe: new Set() }); o[p.v === 'same' ? 'same' : 'maybe'].add(x.k); }
  const paused = !!(await api.storage.local.get('fcPause')).fcPause;
  const rows = []; let ready = 0, busy = false;
  for (const v of l.slice(0, VS.vmore)) {
    const s = await PP_CLIPS.stateOf(v, jobs), on = v.stills.filter(x => x.on).length, o = P[v.id], same = o ? o.same.size : 0, maybe = o ? [...o.maybe].filter(k => !o.same.has(k)).length : 0;
    if (s.s === 'line' || s.s === 'now') busy = true; else if (!s.s && on && !v.old) ready++;
    const say = s.s === 'line' ? [paused ? 'w' : 'o', paused ? 'Waiting: Keep searching is on Pause' : 'In line'] : s.s === 'now' ? ['o', `Searching, ${s.done} of ${s.of} done`]
      : s.s === 'failed' ? ['w', s.why === 'gone' ? 'The search was removed before it finished' : 'Not searched. The search sites were resting or gave no answer'] : s.s === 'done' ? [same ? '' : 'o', same || maybe ? [same && `${plural(same, 'page')} with the same picture`, maybe && `${maybe} maybe`].filter(Boolean).join(', ') : 'Searched, no other page found'] : ['o', 'Not searched yet'];
    const lock = s.s === 'line' || s.s === 'now' || v.old;
    rows.push(`<article class="vs-vid" data-c="${esc(v.id)}"><div class="vs-top"><div class="vs-vt"><b>${esc(v.title || PP_VIDEO.NET_NAME[v.net] + ' video')}</b><span class="vs-m">${v.net ? `<a href="${safeUrl(v.url)}" target="_blank" rel="noreferrer">${PP_VIDEO.NET_NAME[v.net]}</a>` : 'Dropped in'}${v.pub ? ' · posted ' + esc(vsDay(v.pub)) : ''} · added ${esc(vsDay(v.at))}${v.len ? ' · ' + PP_CLIPS.clock(v.len) + ' long' : ''}</span></div><span class="sp"></span>
      <span class="vs-sign">${vsDot(say[0])}<b>${say[1]}</b></span>${same + maybe ? `<button class="btn kbtn" data-act="vssee" data-v="${esc(c.id)}">See the results</button>` : ''}
      <button class="btn kbtn" data-act="vsvgo" data-v="${esc(v.id)}"${lock || !on ? ' disabled' : ''}>${s.s === 'done' || s.s === 'failed' ? 'Search again' : 'Search'}</button><button class="btn kbtn" data-act="vsvdel" data-v="${esc(v.id)}"${lock && !v.old ? ' disabled' : ''} aria-label="Remove this video" title="Remove this video">${CRI.x}</button></div>
      <div class="vs-stills">${v.stills.map(x => `<label class="vs-still${x.on ? ' on' : ''}" title="${esc(VS_WHYNOT[x.why] || '')}"><input type="checkbox" data-act="vsvon" data-v="${esc(v.id + '|' + x.s)}"${x.on ? ' checked' : ''}${lock ? ' disabled' : ''}><img src="${esc(x.th)}" alt=""><span>${x.k === 'cover' ? 'Cover' : x.t != null ? PP_CLIPS.clock(x.t) : 'Still ' + x.part}${x.why ? ` · ${{ dark: 'dark', blurry: 'blurry', face: 'person' }[x.why]}` : ''}</span></label>`).join('')}</div>
      ${v.net && !v.stills.some(x => x.k === 'still') ? '<p class="vs-foot">Only the cover could be read. Drop the original video in for stills from the middle of it.</p>' : ''}</article>`);
  }
  const err = VS.bad && VS.bad.cl === c.id ? VS.bad.text : '';
  const add = `<section class="card vs-card" id="vsVAdd"><div class="vs-top"><div><h2>Add a video</h2><p>PageProof takes its cover and best stills, then looks for them on Google Lens, Yandex and Bing.</p></div></div>
    <div class="vs-chk vs-vlink"><input id="vsVUrl" type="url" placeholder="Link to a post on Instagram, TikTok, Facebook, YouTube or X" aria-label="Link to the video" maxlength="2000"><button class="btn kbtn${wait.length ? '' : ' primary'}" data-act="vsvadd"${VS.adding ? ' disabled' : ''}>Add this link</button></div>
    <div class="vs-drop" id="vsDrop"><b>Or drop the original video here</b><span class="vs-m">Stills are taken on this computer. The video itself is never sent anywhere or copied into PageProof.</span><label class="btn kbtn">Choose a video<input type="file" id="vsFile" accept="video/*,.mov,.mkv,.m4v" multiple hidden></label></div>
    <p class="vs-foot" id="vsVSay" role="status">${esc(VS.adding || err)}</p></section>`;
  const have = l.length ? `<section class="card vs-card vs-gap" id="vsVList"><div class="vs-top"><div><h2>${plural(l.length, 'video')} of ${esc(c.name)}</h2><p>Ticked stills are searched. Pick ones with something special in them.</p></div><span class="sp"></span>${ready ? `<button class="btn kbtn" data-act="vsvall">${ready === 1 ? 'Search the new video' : `Search the ${ready} new videos`}</button>` : ''}</div>
      ${rows.join('')}${l.length > VS.vmore ? `<button class="btn kbtn" data-act="vsvmore">Show ${Math.min(20, l.length - VS.vmore)} more</button>` : ''}</section>` : '';
  if (busy) vsVWatch();
  return `<div class="vs-bar1"><select id="vsVClient" data-act="vsvcl" aria-label="Whose video">${list.map(x => `<option value="${esc(x.id)}"${x.id === c.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div><div class="vs-two vs-even"><div class="vs-col">${vsShelf(c, wait)}</div><div class="vs-col">${add}${await vsReads(c)}</div></div>${have}`;
}
// While a search runs, the page follows it without touching a box you are typing in.
let VS_VT = null;
function vsVWatch() {
  clearTimeout(VS_VT);
  VS_VT = setTimeout(async () => {
    if (state.shown !== 'video' || state.vsTab !== 'videos') return;
    const i = document.getElementById('vsVUrl');
    if (VS.adding || (i && i.value) || (document.activeElement && document.activeElement.id === 'vsVUrl')) { vsVWatch(); return; }
    render(true);
  }, 4000);
}
const vsVSay = t => { VS.adding = t; const e = document.getElementById('vsVSay'); if (e) e.textContent = t; for (const b of document.querySelectorAll('[data-act="vsvadd"]')) b.disabled = !!t; };
const VS_VERR = {
  link: 'That is not a link to one video. Open the post itself and copy its address.',
  rest: 'That site is being left alone for a while, so its cover could not be read now. Try later, or drop the original video in.',
  wall: 'No picture could be read from that post. Check that this browser is signed in there, or drop the original video in.',
  play: 'This browser cannot play that file, so no stills could be taken. Try an MP4 of it.',
};
async function vsVAdd(id, work) {
  if (VS.adding) return;
  VS.bad = null; vsVSay('Reading the video…');
  let r = null;
  try { r = await work(); } catch (e) { console.warn('PageProof video:', e); r = { err: 'wall' }; }
  vsVSay('');
  if (r && r.err) VS.bad = { cl: id, text: VS_VERR[r.err] || VS_VERR.wall };
  else if (r && r.had) toast('That video is already on the list.');
  else toast('Added. The best stills are ticked.');
  if (state.shown === 'video' && state.vsTab === 'videos') render(true);
  return r;
}
async function vsVFiles(files) {
  const id = VS.cl, l = [...files].filter(f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(f.name));
  if (!l.length) { toast('That is not a video file.'); return; }
  for (const f of l) await vsVAdd(id, () => PP_CLIPS.addFile(id, f, (n, of) => vsVSay(`Taking stills from ${f.name}: ${n} of ${of}`)));
}
function vsVideosAfter() {
  const u = document.getElementById('vsVUrl'), d = document.getElementById('vsVAdd'), f = document.getElementById('vsFile');
  if (u) u.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ACTS.vsvadd(); } });
  if (f) f.addEventListener('change', () => vsVFiles(f.files));
  if (!d) return;
  const box = document.getElementById('vsDrop');
  // Dropping anywhere on the card works. It never reaches the page's own photo drop.
  d.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); box.classList.add('over'); });
  d.addEventListener('dragleave', e => { if (!d.contains(e.relatedTarget)) box.classList.remove('over'); });
  d.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); box.classList.remove('over'); vsVFiles(e.dataTransfer.files); });
}
// ---------------------------------------------------------------- the shelf (Ben's pick 9)
VS.pick = new Set();
// Found on an account and not searched yet.
const vsWaits = v => !!v.look && !v.job && !v.did;
const VS_NET_SAY = { yt: 'Public feed, no page opened', ig: 'One quiet page', tt: 'One quiet page', fb: 'One quiet page', x: 'One quiet page' };
const VS_LOOK_ERR = { wall: 'Signed out there in this browser. Sign in, then press Look now', robot: 'It asked for a robot check, so it rests', read: 'The page opened, but PageProof could not read it', open: 'The page did not open', gone: 'No such channel', nobody: 'No account with this name, or it is private' };
function vsShelf(c, wait) {
  const nh = PP_VIDEO.allHandles(c).length, pick = wait.filter(v => VS.pick.has(v.id)).length;
  const cards = wait.slice(0, VS.wmore || 12).map(v => `<article class="vs-new1${VS.pick.has(v.id) ? ' on' : ''}" data-c="${esc(v.id)}"><label><input type="checkbox" data-act="vswpick" data-v="${esc(v.id)}"${VS.pick.has(v.id) ? ' checked' : ''} aria-label="Pick this video"><img src="${esc((v.stills[0] || {}).th || '')}" alt=""></label>
    <b>${esc(v.title || PP_VIDEO.NET_NAME[v.net] + ' video')}</b><span class="vs-m"><a href="${safeUrl(v.url)}" target="_blank" rel="noreferrer">${PP_VIDEO.NET_NAME[v.net]}</a>${v.pub ? ', ' + esc(vsDay(v.pub)) : ', found ' + esc(vsDay(v.at))}</span><button class="vs-a" data-act="vswhide" data-v="${esc(v.id)}">Not this one</button></article>`).join('');
  return `<section class="card vs-card" id="vsShelf"><div class="vs-top"><div><h2>New videos from ${esc(c.name)}</h2><p>${!nh ? 'Add their accounts on the Clients tab first.' : PP_SHELF.on(c) ? `${plural(nh, 'account')} looked at once a day while Keep searching is on. Newest first.` : 'Off for this client. Look now still works.'}</p></div><span class="sp"></span>
    <button class="btn kbtn" data-act="vslook"${!nh || VS.looking ? ' disabled' : ''}>${VS.looking ? 'Looking…' : 'Look now'}</button>${wait.length ? `<button class="btn primary" data-act="vswgo"${VS.adding ? ' disabled' : ''}>${pick ? `Search the ${pick === 1 ? 'picked one' : pick + ' picked'}` : wait.length === 1 ? 'Search it' : `Search all ${wait.length}`}</button>` : ''}</div>
    <p class="vs-foot" id="vsLookSay" role="status">${esc(VS.looking || '')}</p>
    ${wait.length ? `<div class="vs-shelf">${cards}</div>${wait.length > (VS.wmore || 12) ? `<button class="btn kbtn" data-act="vswmore">Show ${Math.min(24, wait.length - (VS.wmore || 12))} more</button>` : ''}` : nh ? '<p class="vs-foot">Nothing new waiting. Videos you searched are in the list below.</p>' : ''}</section>`;
}
async function vsReads(c) {
  const l = await PP_SHELF.accounts(c); if (!l.length) return '';
  return `<section class="card vs-card" id="vsReads"><div class="vs-top"><div><h2>How each account is read</h2><p>At PageProof's usual slow pace and daily limits.</p></div><span class="sp"></span>${kSeg('Look every day', 'vsshelf', [['day', 'Daily'], ['off', 'Off']], PP_SHELF.on(c) ? 'day' : 'off')}</div>
    ${l.map(a => vsLine(a.err ? 'w' : a.okAt ? '' : 'o', `<b>${PP_VIDEO.NET_NAME[a.net]}</b> ${esc(PP_VIDEO.at(a))}<br><span class="vs-m">${a.err ? VS_LOOK_ERR[a.err] || VS_LOOK_ERR.open : a.net === 'yt' ? 'Public feed, every 6 hours' : VS_NET_SAY[a.net] + ', once a day'}${!a.err && a.none ? '. No videos among its latest posts' : ''}${a.err === 'read' && a.signed ? '. You are signed in, so that is not the reason' : ''}</span>`, `<span class="vs-m">${a.at ? `${crAgo(a.at)}${a.n ? ', ' + a.n + ' found' : ''}` : 'Not looked at yet'}</span>`)).join('')}</section>`;
}
function vsShelfStats(O) {
  const ks = PP_VIDEO.NETS.filter(([k]) => O[k]); if (!ks.length) return '';
  return `<section class="card vs-card" id="vsShelfStats"><h2>New videos, by network</h2><p>If the daily look works, and if those videos are used elsewhere.</p><div class="vs-scroll"><table class="vs-tbl"><thead><tr><th></th><th>Accounts</th><th>Could not read</th><th>New videos</th><th>Searched</th><th>Used elsewhere</th></tr></thead><tbody>${ks.map(([k, l]) => `<tr><th>${l}</th><td>${O[k].acc}</td><td>${O[k].bad}</td><td>${O[k].n}</td><td>${O[k].searched}</td><td>${O[k].used}</td></tr>`).join('')}</tbody></table></div></section>`;
}
async function vsVSearch(ids) {
  if (VS.adding) return;
  let r; try { r = await PP_CLIPS.search(VS.cl, ids, (i, n) => vsVSay(`Reading stills of video ${i} of ${n}. Instagram and Facebook take up to half a minute each.`)); } finally { vsVSay(''); }
  VS.pick = new Set();
  if (r.err) toast(r.err === 'none' ? 'Tick at least one still first.' : 'No picture search site is switched on. See Settings.');
  else toast(`Searching with ${plural(r.n, 'picture')}. It runs in the Keep searching tab, and the results show here.`);
  render(true);
}
Object.assign(ACTS, {
  vsvcl: (v, el) => { VS.cl = el.value; VS.vmore = 20; render(true); },
  vsvadd: async () => {
    const i = document.getElementById('vsVUrl'), t = i.value.trim(), id = VS.cl;
    if (!t) { toast('Paste the link to a video first.'); i.focus(); return; }
    await vsVAdd(id, () => PP_CLIPS.addLink(id, t));
  },
  vsvon: async (v, el) => { const [cid, s] = v.split('|'), on = el.checked; await PP_CLIPS.edit(VS.cl, cid, c => { const x = c.stills.find(q => q.s === s); if (x) x.on = on; }); render(true); },
  vsvgo: v => vsVSearch([v]),
  vsvall: async () => { const jobs = new Map(), ids = []; for (const v of await PP_CLIPS.list(VS.cl)) if (!vsWaits(v) && !v.old && v.stills.some(x => x.on) && !(await PP_CLIPS.stateOf(v, jobs)).s) ids.push(v.id); await vsVSearch(ids); },
  vsvdel: async v => { const id = VS.cl, undo = await PP_CLIPS.remove(id, v); toast('Video taken off the list. Pages it found stay in Results.', async () => { await undo(); render(true); }); render(true); },
  vsvmore: () => { VS.vmore += 20; render(true); },
  vsshelf: async v => { await PP_VIDEO.edit(VS.cl, c => { c.shelf = v; }); render(true); },
  vswpick: (v, el) => { if (el.checked) VS.pick.add(v); else VS.pick.delete(v); render(true); },
  vswmore: () => { VS.wmore = (VS.wmore || 12) + 24; render(true); },
  vswhide: async v => { const id = VS.cl, undo = await PP_CLIPS.remove(id, v); VS.pick.delete(v); toast('Left out. It does not come back.', async () => { await undo(); render(true); }); render(true); },
  vswgo: async () => { const w = (await PP_CLIPS.list(VS.cl)).filter(vsWaits), p = w.filter(v => VS.pick.has(v.id)); await vsVSearch((p.length ? p : w).map(v => v.id)); },
  vslook: async () => {
    if (VS.looking) return;
    const id = VS.cl, say = t => { VS.looking = t; const e = document.getElementById('vsLookSay'); if (e) e.textContent = t; };
    say('Looking at their accounts…'); await render(true); let r = null;
    try { r = await PP_SHELF.lookNow(id, (i, n, a) => say(`Looking at ${PP_VIDEO.NET_NAME[a.net]} ${PP_VIDEO.at(a)}, ${i} of ${n}`)); } catch (e) { console.warn('PageProof video shelf:', e); }
    say('');
    toast(!r ? 'The look stopped because of an error.' : r.busy ? 'PageProof is already looking at an account. Try again in a minute.' : `${r.n ? plural(r.n, 'new video') : 'No new videos'}${r.bad ? `. ${plural(r.bad, 'account')} could not be read` : ''}${r.rest ? `. ${plural(r.rest, 'account')} left for later, the site is resting` : ''}.`);
    if (state.shown === 'video' && state.vsTab === 'videos') render(true);
  },
  // The still beside their picture on the Compare page.
  vscmp: async v => {
    const i = v.indexOf('|'), id = v.slice(0, i), x = (await PP_VIDEO.results(id)).items[v.slice(i + 1)], h = x && vsHit(x); if (!h) return;
    const a = (await PP_CLIPS.pics(h.clip))[h.s]; let b = null;
    if (!a) { toast('The still is no longer kept.'); return; }
    try { const r = await fetch(h.img, { credentials: 'omit' }); if (r.ok) b = await r.blob(); } catch (e) { /* said below */ }
    if (!b) { toast('That picture could not be downloaded. Open the page and look at it there.'); return; }
    const c = await PP_VIDEO.client(id);
    await PP_DB.put({ id: 'compare-rs', a: { blob: a.b, name: (c ? c.name + ', ' : '') + vsWhere(h).replace(/^(the|a) /, '') }, b: { blob: b, name: x.site + ' copy', src: /^https?:/.test(h.img) ? h.img : x.url } });
    api.tabs.create({ url: api.runtime.getURL('compare.html?from=revsearch') });
  },
});
