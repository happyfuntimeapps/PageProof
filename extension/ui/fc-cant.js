// Copies found › Could not check (improvement pick 5), the reasons after Remove (pick 13) and
// "You removed this before" (pick 8), 2026-12-22. Loaded before fc-found.js, used by it.
let CANT = [];
const CANT_TAB = 'Could not check';
async function cantLoad() { try { CANT = await PP_CANT.list(); } catch (e) { CANT = []; } return CANT; }
// The ones on this tab (Websites or Social media), for the client and the words you filter by.
function cantRows() {
  const q = String(state.fq || '').trim().toLowerCase();
  return CANT.filter(x => PP_CANT.social(x.url) === (state.fTab === 'social') && !(typeof RS_LISTS !== 'undefined' && RS_LISTS.isHidden(x.site, x.url))
    && (state.fClient === 'Any' || (x.client || 'Client unknown') === state.fClient) && (!q || [x.site, x.url, x.title, x.name, x.client].join(' ').toLowerCase().includes(q)));
}
async function cantHtml() {
  const xs = cantRows();
  if (!xs.length) return `<div class="cempty" id="cantEmpty"><b>Nothing here</b>When Google says a page has the exact photo but PageProof could not open that page to compare, it waits here for you.</div>`;
  const shown = xs.slice(0, 100), ph = new Map((await FC.DB.getMany('photos', [...new Set(shown.map(x => x.photo))])).filter(Boolean).map(p => [p.id, p]));
  const quiet = (await FC.keep()).quietPages !== false && state.fTab !== 'social';
  return `<div class="cantnote" id="cantNote">Google listed these as exact matches, but PageProof could not compare the pictures. Open the page and look yourself.${quiet ? ' Pages that turned PageProof away are also tried once in a quiet tab.' : ''}</div>
    ${shown.map(x => `<div class="crow cantrow" data-cant="${esc(x.id)}">
      <div class="cpair"><img class="ours" data-our="${esc(x.photo)}" src="${oursImg(ph.get(x.photo))}" alt="Your client's photo" loading="lazy">${x.thumb || x.img ? `<img class="thumb" src="${safeImg(x.thumb || x.img)}" alt="Their picture" loading="lazy" referrerpolicy="no-referrer">` : '<span class="thumb nopic">No picture</span>'}</div>
      <div class="cinfo"><div class="l1"><b>${siteShown(x.site)}</b><span class="tag blue">Google said exact</span></div>
        <a class="curl" href="${safeUrl(x.url)}" target="_blank" rel="noreferrer" data-act="openlink" title="Open this page in a new tab"><span>${esc(x.title || x.url.replace(/^https?:\/\/(www\.)?/, ''))}</span>${ic('ext', 13)}</a>
        <div class="l3">${esc(x.name)}${x.client ? ' · ' + esc(x.client) : ''} · found ${shortDate(x.at).toLowerCase()}</div></div>
      <div class="cantwhy"><b>${esc(PP_CANT.WHY[x.why] || PP_CANT.WHY.noread)}</b>${x.q ? `<span>Tried in a quiet tab ${shortDate(x.q.at).toLowerCase()}</span>` : ''}</div>
      <div class="acts"><button class="btn sm primary" data-act="cantyes" data-v="${esc(x.id)}" title="Adds it to New, where you mark it Stolen or Licensed">It is a copy</button><button class="btn sm" data-act="cantno" data-v="${esc(x.id)}" title="Takes it off this list for good">Not a copy</button></div></div>`).join('')}
    ${xs.length > shown.length ? `<div class="cantnote">and ${(xs.length - shown.length).toLocaleString()} more. They show as you answer these.</div>` : ''}`;
}
Object.assign(ACTS, {
  cantyes: async id => {
    const it = await PP_CANT.drop(id);
    if (!it) return render(true);
    const ph = (await FC.DB.get('photos', it.photo)) || {};
    await FC.rescue({ fcId: it.photo, name: it.name, hash: ph.hash }, { url: it.url, key: it.key, site: it.site, title: it.title, thumb: it.thumb, img: it.img, engines: it.engines, exact: true, verdict: 'maybe' }, 'a page PageProof could not check');
    PP_STATS.add('cant.copy');
    const copy = it.photo + '|' + it.key;
    HIST.push({ label: it.site + ' added to New', undo: async () => {
      const c = await FC.DB.get('copies', copy);
      if (c && c.status === 'new') { await FC.DB.del('copies', copy); FC.touch('copies'); }
      await PP_CANT.back(it);
    } });
    dropFC(); toastUndo(it.site + ' added to New. Mark it Stolen or Licensed there.'); render(true);
  },
  cantno: async id => {
    const it = await PP_CANT.drop(id);
    if (!it) return render(true);
    await RS_REJECT.add(it.url, it.name, 'nomatch');
    PP_STATS.add('cant.no');
    HIST.push({ label: it.site + ' taken off the list', undo: async () => { await RS_REJECT.remove(it.url, it.name, 'nomatch'); await PP_CANT.back(it); } });
    toastUndo(it.site + ' is not a copy. It won\'t come back for this photo.'); render(true);
  },
});

// ---------------------------------------------------------------- pick 8: you removed this before
// Only what YOU removed counts (never what PageProof put away by itself). A grey tag, nothing more:
// the copy stays where it is and is never answered, hidden or folded because of it.
let RMB = { d: null, g: -1 };
function rmBefore(c) {
  if (!c || c.status !== 'new' || !FCD) return '';
  if (RMB.d !== FCD.copies || RMB.g !== FCD_GEN) {
    const page = new Map(), site = new Map();
    for (const x of FCD.copies) {
      const mine = x.status === 'removed' && !x.removedBy;
      if (mine) { const k = x.pk || FC.pageKey(x.url); if (!page.has(k)) page.set(k, new Set()); page.get(k).add(x.photo); }
      if (mine || x.status === 'stolen' || x.status === 'licensed') { const k = rmKey(x); if (!k) continue; const s = site.get(k) || [0, 0]; s[1]++; if (mine) s[0]++; site.set(k, s); }
    }
    RMB = { d: FCD.copies, g: FCD_GEN, page, site };
  }
  const p = RMB.page.get(c.pk || FC.pageKey(c.url)), n = p ? [...p].filter(x => x !== c.photo).length : 0;
  if (n) return `You removed ${n === 1 ? 'another photo' : n + ' other photos'} on this page`;
  const s = RMB.site.get(rmKey(c));
  return s && s[0] >= 3 && s[0] === s[1] ? `You removed ${s[0]} of ${s[1]} copies ${isSoc(c) ? 'by this account' : 'on this site'}` : '';
}
const rmKey = c => isSoc(c) ? (c.acct ? 'a:' + c.acct.key : '') : 's:' + c.site;
const rmTag = c => { const t = rmBefore(c); return t ? `<span class="tag grey rmtag" title="Only a reminder. This copy still waits for your answer.">${t}</span>` : ''; };

// ---------------------------------------------------------------- pick 13: why you removed it
// Five short reasons under the "removed" note. Skipping them is fine. They are only counted.
const RM_WHY = [['license', 'They have a license'], ['notours', 'Not our photo'], ['embed', 'Embed or repost'], ['small', 'Too small a use'], ['gone', 'Page is gone']];
function toastWhy(ids) {
  const el = document.getElementById('toast');
  if (!el || !ids || !ids.length) return;
  const d = document.createElement('div');
  d.className = 'twhy'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Why did you remove it? You can skip this.');
  d.innerHTML = '<span>Why? (skip it if you like)</span>' + RM_WHY.map(([k, l], i) => `<button class="btn" data-why="${k}"><kbd>${i + 1}</kbd>${l}</button>`).join('');
  d.onclick = e => { const b = e.target.closest('[data-why]'); if (b) saveWhy(ids, b.dataset.why); };
  el.append(d); el.classList.add('why');
  // After the redraw: beside an open copy the note moves left, so its answer buttons stay free.
  const place = () => {
    const dr = document.querySelector('.content > .drawer'), box = document.querySelector('.content');
    const l = box && box.getBoundingClientRect().left, r = dr && dr.getBoundingClientRect().left;
    if (!d.isConnected || !dr || r - l < 420) return el.classList.remove('beside');
    el.style.setProperty('--tw-x', Math.round((l + r) / 2) + 'px'); el.style.setProperty('--tw-w', Math.round(r - l - 24) + 'px');
    el.classList.add('beside');
  };
  place(); setTimeout(place, 400);
  clearTimeout(ppToastTimer);
  ppToastTimer = setTimeout(() => el.classList.remove('show'), 9000);
}
const whyOpen = () => { const el = document.getElementById('toast'); return el && el.classList.contains('show') ? el.querySelector('.twhy') : null; };
function saveWhy(ids, k) {
  const w = RM_WHY.find(x => x[0] === k);
  if (!w) return;
  toast('Noted: ' + w[1] + '.');
  // After the answer itself is saved (inTurn keeps the click order).
  return inTurn(async () => {
    const cs = (await FC.DB.getMany('copies', ids)).filter(c => c && c.status === 'removed');
    for (const c of cs) c.rmWhy = k;
    if (!cs.length) return;
    await FC.DB.putMany('copies', cs);
    if (FCD) for (const c of FCD.copies) if (ids.includes(c.id)) c.rmWhy = k;
    PP_STATS.add('rm.why.' + k, cs.length);
  });
}
// The Removed tab: how often each reason was picked.
function whyLine(xs) {
  const n = RM_WHY.map(([k, l]) => [l, xs.filter(c => c.rmWhy === k).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  return n.length ? `<div class="whyline" id="rmWhy"><b>Your reasons</b>${n.map(([l, c]) => `<span>${l} <b class="num">${c.toLocaleString()}</b></span>`).join('')}</div>` : '';
}
