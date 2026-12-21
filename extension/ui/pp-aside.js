// Set aside for you (Pixmole picks 1-4, 2026-12-03). Pixmole's new AI clears matches that need no
// action and says how many it cleared. PageProof already clears copies by its own rules; this file
// makes that visible and checkable:
//   1. Home: one line "PageProof set aside N copies by itself", by reason, and how many are left.
//   2. Copies found › Set aside tab: every copy PageProof put away by itself, the reason in words,
//      and Bring back (it goes to New and is never put away again by the same rule).
//   3. A weekly spot check: up to 10 of the week's set-aside copies, Right or Bring back on each.
//   4. A suggested answer on each new copy (outlined button + reason). Enter takes it; nothing is
//      ever answered by itself.
// Loaded after fc-found.js and pp-home.js. Never answers Stolen; never hides a Stolen copy.
(() => {
  // ---------------------------------------------------------------- 1/2. what counts as set aside
  const KINDS = {
    approved: 'Approved site',
    gone: 'Page gone',
    xsusp: 'Account suspended',
    xdel: 'Post deleted',
    sitegone: 'Site gone',
    spam: 'Spam blog',
    adult: 'Adult site',
    gamble: 'Gambling or dating site',
    wall: 'Hidden page',
    repost: 'Repost or share',
    notsame: 'Not the same photo',
    notonpage: 'Not on their page',
    notinpost: 'Not in the post',
    linkcard: 'Only a link preview',
    weak: 'Weak Maybe, never answered',
    weaksoc: 'Weak social match',
    oldart: 'Artwork older than the photo',
  };
  const RM = { checker: 'notsame', pagecheck: 'notonpage', postcheck: 'notinpost', linkcard: 'linkcard', weakmaybe: 'weak', weaksocial: 'weaksoc', oldart: 'oldart' };
  const isSocC = c => c.use === 'social';
  // Why PageProof put this copy away by itself, or null. spam: the spam blog reasons (FC.spamMarks),
  // when the copy doesn't carry them (c.spam is filled in on Copies found).
  function asideOf(c, spam, showReposts) {
    if (!c || c.status === 'stolen') return null;
    const one = (k, text) => ({ k, label: k === 'approved' && /account/i.test(c.auto || '') ? 'Approved account' : KINDS[k], text });
    if (c.status === 'removed') {
      const k = RM[c.removedBy];
      if (!k) return null;
      return one(k, {
        oldart: 'Their page' + (c.oldArt && c.oldArt.their ? ' (' + c.oldArt.their + ')' : '') + ' is older than your client\'s photo' + (c.oldArt && c.oldArt.cam ? ' (' + c.oldArt.cam + ')' : '') + ', and only a small part of the photo lines up. It is most likely artwork, a sign, a logo or a flag that is in the photo.',
        notsame: c.art ? 'Only artwork, a sign, a logo or a flag in your client\'s photo lines up. Their picture is that artwork itself, not your client\'s photo of it.' : c.otherShot ? 'The photo check found another shot of the same place or moment, not your client\'s photo.' : 'The photo check found too few matching details to call it the same photo.',
        notonpage: 'Their picture is on another website, and none of the pictures on their own page is your client\'s photo.',
        notinpost: c.early && c.early.post ? 'The post went up on ' + new Date(c.early.post).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ', before your client\'s photo was taken (' + new Date(c.early.photo).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + '), so it can\'t hold it. Google matched a picture elsewhere on that page.' : 'None of the post\'s own pictures is your client\'s photo (Google matched a comment, a link preview or a suggested post).',
        linkcard: 'The photo is only in a link preview of another site\'s article. The account didn\'t post it.',
        weaksoc: ({ post: 'The post\'s own picture is a different photo. Google only had its small preview, and matched a picture elsewhere on that page.', date: 'The post\'s date is before your client\'s photo was taken, and Google only had its small preview.', low: 'Under 90% lines up on Google\'s small preview only, and the post itself never showed the photo.' })[c.weakSoc] || 'Google only had its small preview, and the post itself did not show the photo.',
        weak: 'A Maybe under ' + (typeof FC_RULES !== 'undefined' ? FC_RULES.WEAK_PCT : 50) + '% that nobody answered for ' + (typeof FC_RULES !== 'undefined' ? FC_RULES.WEAK_DAYS : 30) + ' days.',
      }[k]);
    }
    if (c.status === 'licensed') return c.auto ? one('approved', c.auto + ', so it was filed as Licensed.') : null;
    if (c.status !== 'new' || c.backIn) return null;
    const sp = spam === undefined ? c.spam : spam;
    if (sp && sp.length) {
      if (/^Their page is gone/.test(sp[0])) return one('gone', 'Their page answers "Page not found".');
      if (sp[0] === FC.X_SUSP_WHY) return one('xsusp', 'X says this post is from a suspended account, so it can\'t be seen any more.');
      if (sp[0] === FC.X_DEL_WHY) return one('xdel', 'X says this post was deleted.');
      if (sp[0] === FC.ADULT_WHY) return one('adult', 'Their page has ' + sp.slice(1).join(', ') + '.');
      if (sp[0] === FC.LIST_ADULT_WHY) return one('adult', 'The site is on a free public list of adult sites.');
      if (sp[0] === FC.LIST_GAMBLE_WHY) return one('gamble', 'The site is on a free public list of gambling or dating sites.');
      if (sp[0] === FC.WALL_WHY) return one('wall', 'Their page only shows a "Checking your browser" screen, and the photo comes from another site.');
      if (/^Site no longer exists/.test(sp[0])) return one('sitegone', 'The website no longer exists (its address leads nowhere).');
      return one('spam', sp.join(' · ') + '.');
    }
    if (!showReposts && isSocC(c) && c.rp && c.rp.state === 'repost') return one('repost', 'The account only shared someone else\'s post. The original poster is the lead.');
    return null;
  }
  // When it was put away (for "since yesterday" and the weekly spot check).
  const asideAt = (c, k) => Date.parse((k === 'gone' ? c.pageGone : (k === 'xsusp' || k === 'xdel') ? c.xGone && c.xGone.at : (c.status === 'removed' || c.status === 'licensed') ? c.answered : '') || c.firstSeen || '') || 0;

  // Every set-aside copy, worked out from the saved copies (Home and the spot check).
  async function asideList() {
    const st = await api.storage.local.get(['ppShowReposts', 'rsHidden']);
    const every = await FC.allCopies();
    await FC.goneLoad();
    if (typeof PP_BAD !== 'undefined') await PP_BAD.prepare(every.filter(c => c.status === 'new').map(c => c.site)).catch(() => {});
    const spam = FC.spamMarks(every), hidden = (typeof RS_LISTS !== 'undefined' && RS_LISTS.hidden) || st.rsHidden || [];
    const shown = await FC.shownCountries(), pursue = await FC.pursueSites();
    const out = [];
    for (const c of every) {
      const a = asideOf(c, spam.get(c.id) || null, !!st.ppShowReposts);
      if (!a || FC.hiddenCopy(c, hidden)) continue;
      if (!isSocC(c) && FC.countryHides(c.site, shown, pursue)) continue;   // the same countries Copies found shows
      out.push({ c, ...a, at: asideAt(c, a.k) });
    }
    return out;
  }
  // Home's numbers, kept for 30 minutes (and worked out again when copies change).
  async function summary() {
    const got = await api.storage.local.get(['fcChanged', 'ppAsideSum', 'ppHomeSum']);
    const key = [(got.fcChanged && got.fcChanged.at) || 0, new Date().toDateString(), (typeof RS_LISTS !== 'undefined' && RS_LISTS.hidden.length) || 0].join('|');
    const old = got.ppAsideSum;
    if (old && old.key === key && Date.now() - old.at < 30 * 60000) return old;
    const xs = await asideList(), now = Date.now();
    const day = xs.filter(x => x.at > now - 864e5), week = xs.filter(x => x.at > now - 7 * 864e5);
    const use = day.length ? day : week;
    const by = {};
    for (const x of use) by[x.k] = (by[x.k] || 0) + 1;
    const sum = { key, at: now, n: use.length, span: day.length ? 'day' : 'week', total: xs.length, by: Object.entries(by).sort((a, b) => b[1] - a[1]) };
    await api.storage.local.set({ ppAsideSum: sum }).catch(() => {});
    return sum;
  }

  // Bring back: the copy goes to New, and the rule that put it away leaves it alone from now on
  // (c.backIn). Gives back an undo.
  async function bringBack(ids) {
    const got = (await FC.DB.getMany('copies', [].concat(ids))).filter(Boolean);
    const moving = got.filter(c => c.status === 'removed' || c.status === 'licensed').map(c => c.id);
    const flag = got.filter(c => c.status === 'new' || c.status === 'later');
    const undoAns = moving.length ? await FC.answer(moving, 'new', { backIn: 1, removedBy: '', auto: '' }) : null;
    for (const c of flag) c.backIn = 1;
    if (flag.length) { await FC.DB.putMany('copies', flag); FC.touch('copies'); }
    return async () => {
      if (undoAns) await undoAns();
      if (flag.length) { const now = (await FC.DB.getMany('copies', flag.map(c => c.id))).filter(Boolean); for (const c of now) delete c.backIn; await FC.DB.putMany('copies', now); FC.touch('copies'); }
    };
  }

  // ---------------------------------------------------------------- 3. weekly spot check
  // Monday of this week (the spot check is one per week, picked the first time Home opens).
  const weekOf = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const SPOT_N = 10, SPOT_MIN = 3;
  let SPOT = null;
  const spotLoad = async () => { SPOT = (await api.storage.local.get('ppSpot')).ppSpot || null; return SPOT; };
  const spotSave = async () => { await api.storage.local.set({ ppSpot: SPOT }).catch(() => {}); };
  spotLoad().catch(() => {});
  // Up to 10 of this week's set-aside copies, taking turns between the reasons, so every rule
  // gets looked at (not 10 spam blogs).
  async function spotEnsure() {
    const wk = weekOf();
    if (SPOT && SPOT.week === wk) return SPOT;
    await spotLoad();
    if (SPOT && SPOT.week === wk) return SPOT;
    const now = Date.now(), xs = (await asideList()).filter(x => x.at > now - 7 * 864e5);
    const by = new Map();
    for (const x of xs.sort(() => Math.random() - 0.5)) { if (!by.has(x.k)) by.set(x.k, []); by.get(x.k).push(x); }
    const pick = [];
    while (pick.length < SPOT_N && [...by.values()].some(l => l.length)) for (const l of by.values()) if (l.length && pick.length < SPOT_N) pick.push(l.shift());
    SPOT = { week: wk, at: now, ids: pick.length >= SPOT_MIN ? pick.map(x => x.c.id) : [], kinds: Object.fromEntries(pick.map(x => [x.c.id, x.k])), ans: {} };
    await spotSave();
    if (typeof PP_STATS !== 'undefined' && SPOT.ids.length) PP_STATS.add('aside.spot.made');
    return SPOT;
  }
  const spotOn = () => !!(SPOT && SPOT.week === weekOf() && SPOT.ids.length && !SPOT.skipped);
  const spotDone = () => spotOn() ? SPOT.ids.filter(id => SPOT.ans[id]).length : 0;
  async function spotAnswer(id, a) {
    if (!spotOn() || !SPOT.ids.includes(id) || SPOT.ans[id] === a) return;
    SPOT.ans[id] = a;
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('aside.spot.' + a + '.' + (SPOT.kinds[id] || 'x'));
    if (SPOT.ids.every(x => SPOT.ans[x]) && !SPOT.finished) SPOT.finished = Date.now();
    await spotSave();
  }
  // 2026-12-04 (Ben: "5 of 10 done" but none were left): a picked copy can leave Set aside some
  // other way (brought back or answered elsewhere, its site hidden, ...). Then nothing is left to
  // answer, so it counts as done ('gone', or 'back' when it was brought back) and never shows again.
  // live(id) = the copy is still on the Set aside tab. Gives true when something changed.
  function spotPrune(live, byId) {
    if (!spotOn()) return false;
    let ch = false;
    for (const id of SPOT.ids) {
      if (SPOT.ans[id] || live(id)) continue;
      const c = byId ? byId(id) : null;
      SPOT.ans[id] = c && c.backIn ? 'back' : 'gone';
      ch = true;
    }
    if (ch && SPOT.ids.every(x => SPOT.ans[x]) && !SPOT.finished) SPOT.finished = Date.now();
    if (ch) spotSave();
    return ch;
  }
  const spotRight = () => SPOT.ids.filter(id => SPOT.ans[id] === 'right').length;

  // ---------------------------------------------------------------- 4. suggested answer
  const VERB = { stolen: 'Stolen', licensed: 'Licensed', removed: 'Remove' };
  function sug(c) {
    if (!c || (c.status !== 'new' && c.status !== 'later') || asideOf(c)) return null;
    // Stolen only for a Same photo (never a Maybe): the same signs as Home's "strong claim".
    // 2026-12-21 (Ben): never when their page is older than the photo itself.
    const older = typeof NX !== 'undefined' && typeof FCD !== 'undefined' && FCD && FCD.photos && NX.beforeCam(c, FCD.photos.get(c.photo));
    if (!older && c.match === 'same' && typeof FC_RULES !== 'undefined' && FC_RULES.isStrong(Object.assign({}, c, { status: 'new' }))) {
      const why = ['same photo'];
      if (c.repeat > 0 || c.known) why.push('stolen before on ' + (isSocC(c) ? 'this account' : 'this site'));
      let use = c.use;
      try { use = FC.useOf(c); } catch (e) { /* the saved one */ }
      if (use === 'shop') why.push('they sell something with it');
      if (c.credit === 'removed') why.push('your client\'s credit was taken off');
      return { v: 'stolen', why: why.join(', ') };
    }
    if (c.credit === 'kept' && c.match === 'same' && !c.repeat && !c.known) return { v: 'licensed', why: 'their copy still carries your client\'s copyright line, which licensed copies usually do' };
    if (c.match === 'maybe' && c.pct != null && c.pct >= 0 && c.pct < 60 && !c.repeat && !c.known && c.use !== 'shop' && c.credit !== 'removed') return { v: 'removed', why: 'only ' + c.pct + '% lines up, and nothing else points to a real copy' };
    return null;
  }
  globalThis.ppSug = sug;
  globalThis.ppSugB = (c, v) => { const s = sug(c); return s && s.v === v ? ' sugg' : ''; };
  globalThis.ppSugFoot = c => { const s = sug(c); return s ? `<div class="sugfoot"><span class="tag sugtag">Suggested</span><span><b>${VERB[s.v]}</b>, because ${esc(s.why)}.</span><span class="faint"><kbd>Enter</kbd> takes it</span></div>` : ''; };

  // ---------------------------------------------------------------- Copies found
  const when = t => { if (!t) return ''; const d = new Date(t), days = Math.floor((Date.now() - t) / 864e5); return days < 1 ? 'today' : days < 2 ? 'yesterday' : days < 7 ? days + ' days ago' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
  globalThis.ppAsideOf = c => asideOf(c, undefined, !!state.fRepost);
  // Only the ones still to answer show in the spot check (answered ones never come back).
  globalThis.ppSpotHas = id => spotOn() && SPOT.ids.includes(id) && !SPOT.ans[id];
  // Copies found: count every picked copy that is no longer on the Set aside tab as done.
  const fcPrune = () => {
    if (!spotOn() || typeof FCD === 'undefined' || !FCD) return;
    const byId = id => FCD.copies.find(c => c.id === id);
    const shown = typeof ppAsideShown === 'function' ? ppAsideShown : c => !!ppAsideOf(c);
    spotPrune(id => { const c = byId(id); return !!c && shown(c); }, byId);
  };
  globalThis.ppSpotTab = cur => {
    if (!spotOn() || typeof FCD === 'undefined' || !FCD) return cur;
    fcPrune();
    const left = SPOT.ids.filter(id => !SPOT.ans[id]).map(id => FCD.copies.find(c => c.id === id)).filter(Boolean);
    const soc = left.filter(isSocC).length;
    return soc > left.length - soc ? 'social' : left.length ? 'web' : cur;
  };
  // Under each row: on the Set aside tab, why it was put away; elsewhere, the suggested answer.
  globalThis.ppAsideRow = c => {
    if (state.fFilter === 'Set aside') {
      const a = ppAsideOf(c);
      if (!a) return '';
      const sp = spotOn() && SPOT.ids.includes(c.id) ? SPOT.ans[c.id] : '';
      return `<div class="l4 asideline"><span class="tag grey">${esc(a.label)}</span><span class="faint">${esc(a.text)}${asideAt(c, a.k) ? ' Set aside ' + esc(when(asideAt(c, a.k))) + '.' : ''}</span>${sp === 'right' ? '<span class="tag ok">✓ You said right</span>' : ''}</div>`;
    }
    const s = sug(c);
    return s && !state.fDense ? `<div class="l4 sugline"><span class="tag sugtag">Suggested</span><b>${VERB[s.v]}</b><span class="faint">because ${esc(s.why)}</span></div>` : '';
  };
  globalThis.ppAsideActs = c => {
    const spot = spotOn() && state.fSpot && SPOT.ids.includes(c.id);
    const right = spot ? `<button class="btn sm${SPOT.ans[c.id] === 'right' ? ' on' : ''}" data-act="spotright" data-v="${esc(c.id)}" title="PageProof was right to set this one aside">Right</button>` : '';
    return `${right}<button class="btn sm" data-act="asideback" data-v="${esc(c.id)}" title="It is a real copy: put it in New, and this rule leaves it alone from now on">Bring back</button>`;
  };
  // The line above the list on the Set aside tab (and the spot check's progress).
  globalThis.ppAsideBar = xs => {
    if (state.fFilter !== 'Set aside') return '';
    if (state.fSpot && spotOn()) {
      fcPrune();
      const n = SPOT.ids.length, done = spotDone(), back = SPOT.ids.filter(id => SPOT.ans[id] === 'back');
      const other = typeof FCD !== 'undefined' && FCD ? SPOT.ids.filter(id => !SPOT.ans[id]).map(id => FCD.copies.find(c => c.id === id)).filter(c => c && (isSocC(c) !== (state.fTab === 'social'))).length : 0;
      const backWhy = [...new Set(back.map(id => KINDS[SPOT.kinds[id]] || 'Other'))];
      return `<div class="banner info asidebar" role="status"><div style="flex:1 1 300px;min-width:0"><b>Weekly spot check · ${done} of ${n} done</b><div style="font-size:13.5px">${done >= n ? `All done, nothing left to check this week. ${spotRight()} right${back.length ? `, ${back.length} brought back (${esc(backWhy.join(', '))}). Claude can see which rule that was in Save stats for Claude.` : '. The rules are doing their job.'}` : 'Was PageProof right to set each one aside? Press <b>Right</b>, or <b>Bring back</b> if it is a real copy.'}${other ? ` ${other} more on the ${state.fTab === 'social' ? 'Websites' : 'Social media'} tab.` : ''}</div></div>${other ? `<button class="btn sm" data-act="ftab" data-v="${state.fTab === 'social' ? 'web' : 'social'}">${state.fTab === 'social' ? 'Websites' : 'Social media'}</button>` : ''}<button class="btn sm" data-act="spotoff">Show everything set aside</button></div>`;
    }
    if (!xs.length) return '';
    const by = {};
    for (const c of xs) { const a = ppAsideOf(c); if (a) by[a.label] = (by[a.label] || 0) + 1; }
    return `<div class="banner info asidebar" role="status"><div style="flex:1 1 300px;min-width:0"><b>PageProof set these ${plural(xs.length, 'copy', 'copies')} aside by itself</b><div style="font-size:13.5px">Nothing here was marked Stolen for you. Each one says why. <b>Bring back</b> puts it in New, and that rule leaves it alone from then on.</div><span class="hchips" style="margin-top:6px">${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([l, n]) => `<span class="hchip">${esc(l)} <b>${n.toLocaleString()}</b></span>`).join('')}</span></div>${spotOn() && spotDone() < SPOT.ids.length ? '<a class="btn sm" href="#found?spot=1">Weekly spot check</a>' : ''}</div>`;
  };
  Object.assign(ACTS, {
    asideback: async id => {
      const c = FCD && FCD.copies.find(x => x.id === id), a = c && ppAsideOf(c);
      const undo = await bringBack([id]);
      if (typeof PP_STATS !== 'undefined') PP_STATS.add('aside.back.' + (a ? a.k : 'x'));
      const wasSpot = SPOT && SPOT.ans ? SPOT.ans[id] : undefined;
      await spotAnswer(id, 'back');
      HIST.push({ label: (c ? (isSocC(c) && c.acct ? c.acct.handle : c.site) : 'Copy') + ' brought back', open: '', undo: async () => { await undo(); if (SPOT && SPOT.ans) { if (wasSpot) SPOT.ans[id] = wasSpot; else delete SPOT.ans[id]; await spotSave(); } } });
      dropFC();
      toastUndo('Brought back to New' + (a ? '. "' + a.label + '" leaves it alone from now on.' : '.'));
      await render(true);
    },
    spotright: async id => { await spotAnswer(id, 'right'); await render(true); },
    spotoff: async () => { state.fSpot = false; await render(true); },
    spotskip: async () => { await spotEnsure(); if (SPOT) { SPOT.skipped = true; await spotSave(); } if (typeof PP_STATS !== 'undefined') PP_STATS.add('aside.spot.skipped'); render(true); },
  });

  // ---------------------------------------------------------------- Home
  const before = homeFinds;
  // eslint-disable-next-line no-global-assign
  homeFinds = async function () {
    const r = await before.apply(this, arguments);
    try {
      if (!(await FC.drive()).done) return r;
      const s = await summary();
      const left = ((await api.storage.local.get('ppHomeSum')).ppHomeSum || {}).nNew;
      const add = [];
      const sp = await spotEnsure();
      if (spotOn() && spotDone() < sp.ids.length) {
        const live = new Set((await asideList()).map(x => x.c.id));
        const got = await FC.DB.getMany('copies', sp.ids.filter(id => !sp.ans[id])).catch(() => []);
        const m = new Map(got.filter(Boolean).map(c => [c.id, c]));
        spotPrune(id => live.has(id), id => m.get(id));
      }
      if (spotOn()) {
        const n = sp.ids.length, done = spotDone();
        if (done < n) add.push({ lvl: 'info', id: 'jobSpot', icon: 'check', title: 'Weekly spot check: was PageProof right to set these ' + n + ' aside?',
          sub: (done ? done + ' of ' + n + ' done. ' : '') + 'Picked at random from this week\'s set-aside copies. About 2 minutes. If you bring one back, PageProof notes which rule set it aside so it can be fixed.',
          btn: { href: '#found?spot=1', label: done ? 'Carry on' : 'Start' }, btn2: { act: 'spotskip', label: 'Not this week' } });
        else if (sp.finished && Date.now() - sp.finished < 864e5) {   // says it is done for a day, then goes away
          const back = sp.ids.filter(id => sp.ans[id] === 'back');
          add.push({ lvl: 'ok', id: 'jobSpot', icon: 'check', title: 'Spot check done for this week: ' + spotRight() + ' right' + (back.length ? ', ' + back.length + ' brought back' : ''), sub: back.length ? 'You brought back ' + plural(back.length, 'copy', 'copies') + ' (' + esc([...new Set(back.map(id => KINDS[sp.kinds[id]] || 'Other'))].join(', ')) + '). It is in Save stats for Claude, so that rule can be looked at.' : 'Nothing was brought back.' });
        }
      }
      if (s && s.n) {
        const t = s.span === 'day' ? 'since yesterday' : 'this week';
        add.push({ lvl: 'ok', id: 'jobAside', icon: 'check', title: `PageProof set aside ${plural(s.n, 'copy', 'copies')} ${t} that need no answer` + (left != null ? `. ${plural(left, 'new copy needs', 'new copies need')} you.` : '.'),
          sub: 'Nothing was thrown away, and each one can be brought back. ' + homeChips(s.by.slice(0, 6).map(([k, n]) => homeChip(KINDS[k] || k, n, '#found?filter=Set+aside'))),
          btn: { href: '#found?filter=Set+aside', label: 'See what was set aside' } });
      }
      // On top of What to do now (after "While you were away"): Ben's design.
      const at = r.jobs[0] && r.jobs[0].id === 'jobSince' ? 1 : 0;
      r.jobs.splice(at, 0, ...add);
    } catch (e) { console.warn('PageProof set aside:', e); }
    return r;
  };

  globalThis.PP_ASIDE = { KINDS, asideOf, asideAt, asideList, summary, bringBack, sug, weekOf, spotEnsure, spotLoad, spotAnswer, get spot() { return SPOT; } };
})();
