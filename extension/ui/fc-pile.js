// The Maybe pile (big batch pick 8, 2026-12-01; moved into All copies on 2026-12-23, when One at a
// time went away, Ben's pick). A button on the New tab turns the list into pictures: 18 Maybes at
// once, your client's photo and theirs side by side. Click (or press 1 to 9) the ones that really are
// your client's photo; one button removes the rest. The picked ones become "Same photo" and stay in
// New for Stolen or Licensed. Undo works. The tab and the filters of the list count here too.
state.fPile = false;
state.mgPick = new Set();
const PILE_PAGE = 18;
const pileOn = () => !!state.fPile && state.fFilter === 'New' && !(state.fTab === 'social' && state.sView === 'accounts');
// rows = the copies the list would show. Ones you skipped wait at the back.
const pileOf = rows => rows.filter(c => c.match === 'maybe' && c.status === 'new')
  .sort((a, b) => (a.skipped || '').localeCompare(b.skipped || '') || (b.repeat > 0) - (a.repeat > 0) || (b.pct || 0) - (a.pct || 0));
function pileBtn(rows) {
  const n = rows.filter(c => c.match === 'maybe').length, on = pileOn();
  if (state.fFilter !== 'New' || (!n && !on) || (state.fTab === 'social' && state.sView === 'accounts')) return '';
  return `<button class="ddb cmd pileb${on ? ' on' : ''}" data-act="pile" aria-pressed="${on}" title="${on ? 'Back to the list' : 'Go through the ones PageProof is not sure about as pictures, 18 at a time'}">${cmdIc('<rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/>')}<b>${on ? 'Back to the list' : 'Maybe pile'}</b>${on ? '' : ` <span class="num">${n.toLocaleString()}</span>`}</button>`;
}
function pileHtml(rows) {
  const M = pileOf(rows), pg = M.slice(0, PILE_PAGE);
  const pick = state.mgPick = new Set([...state.mgPick].filter(id => pg.some(x => x.id === id)));
  if (!pg.length) return '<div class="cempty"><b>No Maybes waiting</b>Every copy PageProof was not sure about has an answer.<div class="row" style="justify-content:center;margin-top:14px"><button class="btn" data-act="pile">Back to the list</button></div></div>';
  const cards = pg.map((x, i) => {
    const on = pick.has(x.id), why = typeof ppMaybeWhy === 'function' ? ppMaybeWhy(x) : '', name = isSoc(x) && x.acct ? x.acct.handle : x.site;
    return `<button class="mgc${on ? ' on' : ''}" data-act="mgpick" data-v="${esc(x.id)}" aria-pressed="${on}" title="${esc(name + (why ? ' · ' + why : ''))}">
        <span class="mgp"><img src="${oursImg(FCD.photos.get(x.photo))}" data-our="${esc(x.photo)}" alt="Your client's photo" loading="lazy"><img src="${theirImg(x)}" alt="Their picture" loading="lazy" referrerpolicy="no-referrer"></span>
        <span class="mgl"><b>${esc(name)}</b><span class="tag ${on ? 'bad' : 'warn'}">${on ? '✓ Copy' : (x.pct >= 0 && x.pct != null ? x.pct + '%' : 'Maybe')}</span></span>${i < 9 ? `<span class="mgk">${i + 1}</span>` : ''}</button>`;
  }).join('');
  const rest = pg.length - pick.size;
  return `<div class="mgrid"><div class="mgbar"><div><b>Maybe pile · ${pg.length} of ${M.length.toLocaleString()}</b><span class="faint">Click the ones that really are your client's photo (or press their number). The rest go to Removed, with Undo.</span></div>
      <span class="faint num">${pick.size} picked</span><button class="btn" data-act="mgskip">Skip this page</button><button class="btn primary" data-act="mgdone">${pick.size ? `${pick.size} ${pick.size === 1 ? 'is a copy' : 'are copies'} · remove the other ${rest}` : `None are copies · remove all ${rest}`}</button></div>
    <div class="mgg">${cards}</div></div>`;
}
const pileIds = () => [...document.querySelectorAll('.mgc')].map(b => b.dataset.v);
Object.assign(ACTS, {
  pile: async () => { state.fPile = !state.fPile; state.mgPick = new Set(); await render(true); scrollTo({ top: 0 }); },
  mgpick: v => { if (state.mgPick.has(v)) state.mgPick.delete(v); else state.mgPick.add(v); render(true); },
  mgskip: () => { const ids = pileIds(); state.mgPick = new Set(); if (ids.length) answerQuick(ids, 'skip', plural(ids.length, 'Maybe') + ' skipped'); render(true); },
  mgdone: async () => {
    const ids = pileIds(), keep = ids.filter(id => state.mgPick.has(id)), rm = ids.filter(id => !keep.includes(id));
    state.mgPick = new Set();
    if (keep.length) {
      // They are copies: "Same photo", still New, so they get Stolen or Licensed next.
      const was = new Map();
      const cs = (await FC.DB.getMany('copies', keep)).filter(Boolean);
      for (const c of cs) { was.set(c.id, c.match); c.match = 'same'; c.byHand = 'pile'; const m = FCD && FCD.copies.find(x => x.id === c.id); if (m) m.match = 'same'; }
      await FC.DB.putMany('copies', cs); FC.touch('copies');
      HIST.push({ label: plural(keep.length, 'copy', 'copies') + ' marked Same photo', undo: async () => { const back = (await FC.DB.getMany('copies', keep)).filter(Boolean); for (const c of back) { c.match = was.get(c.id) || 'maybe'; delete c.byHand; } await FC.DB.putMany('copies', back); FC.touch('copies'); } });
    }
    if (typeof PP_STATS !== 'undefined') { PP_STATS.add('pile.page'); PP_STATS.add('pile.copy', keep.length); PP_STATS.add('pile.removed', rm.length); }
    if (rm.length) answerQuick(rm, 'removed', plural(rm.length, 'Maybe') + ' removed from the pile');
    toastUndo((keep.length ? plural(keep.length, 'copy', 'copies') + ' kept as Same photo. ' : '') + (rm.length ? plural(rm.length, 'Maybe') + ' removed.' : ''));
    render(true);
  },
});
