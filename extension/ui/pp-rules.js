// 4.43 Copies found (picks): rule suggestions above the list and the weak Maybes note on
// Home (the sweep of Stolen sites was removed on 2026-11-30). The work itself is in fc-rules.js. Loaded after ui/fc-found.js and ui/pp-checkup.js.
(() => {
  let SUG = [];
  const TEXT = {
    partner: s => [`You marked ${s.n} copies on ${esc(s.site)} Licensed for ${esc(s.client)}`, `Approve it for ${esc(s.client)}? Its copies of their photos are then Licensed by themselves${s.fresh ? ', including the ' + plural(s.fresh, 'new one', 'new ones') + ' now' : ''}. Other clients are not affected.`, 'Approve for ' + esc(s.client)],
    own: s => [`Is ${esc(s.site)} ${esc(s.client)}'s own site?`, `Its name looks like theirs. Yes approves it for ${esc(s.client)} only, so the ${plural(s.n, 'copy', 'copies')} there ${s.n === 1 ? 'is' : 'are'} Licensed and new ones never land in New.`, 'Yes, their own site'],
  };
  function banner() {
    if (!SUG.length) return '';
    return SUG.map((s, i) => {
      const [t, sub, yes] = TEXT[s.kind](s);
      return `<div class="banner info" role="status" id="rule${i}"><div style="flex:1 1 300px;min-width:0"><b>${t}</b><div style="font-size:13px">${sub}</div></div>
        <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn primary sm" data-act="ruleyes" data-v="${i}">${yes}</button><button class="btn sm" data-act="rulelater" data-v="${i}">Not now</button><button class="btn sm" data-act="ruleno" data-v="${i}">${s.kind === 'own' ? 'No' : 'Never ask for this site'}</button></div></div>`;
    }).join('');
  }
  const before = V.found;
  V.found = async function () {
    const html = await before.apply(this, arguments);
    try { SUG = state.fTab === 'social' ? [] : await FC_RULES.suggestions(Date.now(), typeof FCD !== 'undefined' && FCD ? FCD.copies : null); } catch (e) { console.warn('PageProof rule suggestions:', e); SUG = []; }
    const at = html.indexOf('<section class="card found-card">');
    return at < 0 ? banner() + html : html.slice(0, at) + banner() + html.slice(at);
  };
  Object.assign(V.found, { guard: before.guard, after: before.after, morph: before.morph });

  // Home: weak Maybes put away.
  const home = homeFinds;
  // eslint-disable-next-line no-global-assign
  homeFinds = async function () {
    const r = await home.apply(this, arguments);
    const extra = [];
    try {
      const w = await FC_RULES.weakNote();
      if (w && !w.seen && Date.now() - Date.parse(w.at) < 7 * 864e5) extra.push({ lvl: 'info', id: 'jobWeak', icon: 'check', title: plural(w.n, 'weak Maybe', 'weak Maybes') + ' put away by themselves',
        sub: 'Maybes under 50% that nobody answered for 30 days moved to Removed ("Weak Maybe, never answered"). Put any back from Copies found › Removed.', btn: { href: '#found?filter=Removed', label: 'See them' }, btn2: { act: 'weakseen', label: 'OK' } });
    } catch (e) { console.warn('PageProof Home notes:', e); }
    const okAt = r.jobs.findIndex(j => j.lvl === 'ok');
    if (okAt < 0) r.jobs.push(...extra); else r.jobs.splice(okAt, 0, ...extra);
    return r;
  };

  Object.assign(ACTS, {
    ruleyes: async v => {
      const s = SUG[+v]; if (!s) return;
      const undo = await FC_RULES.accept(s);
      dropFC();
      const msg = s.site + ' approved for ' + s.client + '.';
      HIST.push({ label: msg.replace(/\.$/, ''), undo: async () => { await undo(); dropFC(); } });
      toastUndo(msg);
      render(true);
    },
    rulelater: async v => { const s = SUG[+v]; if (s) await FC_RULES.later(s); render(true); },
    ruleno: async v => { const s = SUG[+v]; if (s) await FC_RULES.never(s); render(true); },
    weakseen: async () => { await FC_RULES.weakSeen(); render(true); },
  });
})();
