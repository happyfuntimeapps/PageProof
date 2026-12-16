// Claims (2026-12-02, Ben): the 5 "Finish this claim" steps are gone. Stolen works like Licensed
// and the next copy opens. 2026-12-16 (Ben): no "sent to legal" hold either: marking Stolen means
// it has gone to legal, after three questions (capture, evidence report, Compare video; stolenAsk
// below). A Stolen copy's panel keeps one button: "Portal lines" (the Add Infringement lines).
// Saved per copy in FC meta 'claims' (strings only, so the settings backup can carry it).
let PP_CLAIMS = {};
const claimsReady = FC.meta.get('claims').then(x => { PP_CLAIMS = x || {}; }).catch(() => {});
const clOf = c => PP_CLAIMS[c && c.id] || {};
// Claim writes go one after another, so a quiet step note never overwrites an answer.
let CL_Q = Promise.resolve();
const clQueue = f => { const r = CL_Q.then(f); CL_Q = r.catch(() => {}); return r; };
function clSet(id, patch) { return clQueue(() => clSet1(id, patch)); }
async function clSet1(id, patch) {
  const all = (await FC.meta.get('claims')) || {};
  const before = all[id] ? { ...all[id] } : null;
  const e = { ...(all[id] || {}), ...patch };
  for (const k of Object.keys(e)) if (e[k] === '' || e[k] == null) delete e[k];
  if (Object.keys(e).length) all[id] = e; else delete all[id];
  PP_CLAIMS = all;
  await FC.meta.set('claims', all); FC.touch('claims');
  if (typeof FC.backupSoon === 'function') FC.backupSoon();
  // Undo puts back exactly what was there.
  return async () => { const a = (await FC.meta.get('claims')) || {}; if (before) a[id] = before; else delete a[id]; PP_CLAIMS = a; await FC.meta.set('claims', a); FC.touch('claims'); };
}
// Sent, closed, or still to finish.
const clDone = c => !!(clOf(c).sent || clOf(c).closed);
const clOpen = c => c && c.status === 'stolen' && !clDone(c);

// Short words for a row in Copies found.
function clRowTag(c) {
  if (c.status !== 'stolen') return '';
  const cl = clOf(c);
  if (cl.closed) return '<span class="tag grey" title="Closed: no actively registered company was found behind this site">Claim closed</span>';
  return '';
}
// The buttons at the bottom of a Stolen copy's panel.
function clFoot(c) {
  const cl = clOf(c);
  if (cl.closed) return `<div class="clfoot clsent"><span><b>Claim closed</b> · not a viable entity</span><button class="btn ghost sm" style="margin-left:auto" data-act="clreopen">Open it again</button></div>`;
  // 2026-12-16 (Ben): no Mark sent to legal. Marking Stolen means it has gone to legal.
  const on = state.portalFor === c.id;
  return `<div class="clfoot clbtns"><button class="btn${on ? ' on' : ''}" data-act="clportal" aria-pressed="${on}">${ic('doc', 15)} ${on ? 'Hide portal lines' : 'Portal lines'}</button></div>`;
}
const clCur = () => FCD && FCD.copies.find(x => x.id === state.open);
Object.assign(ACTS, {
  clportal: async () => {
    const c = clCur(); if (!c) return;
    state.portalFor = state.portalFor === c.id ? '' : c.id;
    await render(true);
    const pc = document.getElementById('portalcard'), sc = document.getElementById('dscroll');
    if (pc && sc) sc.scrollTop = Math.max(0, pc.offsetTop - 12);
  },
  clnotviable: async () => {
    const c = clCur(); if (!c) return;
    const base = FC.baseOf(c.site);
    const was = (typeof entOf === 'function' && entOf(c.site)) ? { ...entOf(c.site) } : null;
    if (!was || was.status !== 'Not a viable entity') await entSet(base, { status: 'Not a viable entity' });
    const undo = await clSet(c.id, { closed: 'notviable', at: '' });
    HIST.push({ label: c.site + ' claim closed', open: c.id, undo: async () => { await undo(); if (was && was.status !== 'Not a viable entity') await entSet(base, { status: was.status }); } });
    dropFC(); toastUndo('Claim closed: ' + base + ' is not a viable entity.');
    render(true);
  },
  clsent: async () => {
    const c = clCur(); if (!c) return;
    let by = ''; try { by = (typeof getName === 'function' ? await getName() : '') || ''; } catch (e) { /* no name */ }
    const undo = await clSet(c.id, { sent: new Date().toISOString(), by, at: '' });
    HIST.push({ label: (isSoc(c) && c.acct ? c.acct.handle : c.site) + ' sent to legal', undo, open: c.id });
    if (state.portalFor === c.id) state.portalFor = '';
    toastUndo((isSoc(c) && c.acct ? c.acct.handle : c.site) + ' marked sent to legal.');
    render(true);
  },
  clreopen: async () => {
    const c = clCur(); if (!c) return;
    const undo = await clSet(c.id, { sent: '', by: '', closed: '' });
    HIST.push({ label: 'claim opened again', undo, open: c.id });
    render(true);
  },
  // Picked copies (copies marked Stolen before this version): mark them all sent in one go.
  bulksent: async () => {
    const ids = state.picked.filter(id => { const c = FCD && FCD.copies.find(x => x.id === id); return c && c.status === 'stolen'; });
    if (!ids.length) return toast('Pick copies marked Stolen first.');
    let by = ''; try { by = (typeof getName === 'function' ? await getName() : '') || ''; } catch (e) { /* no name */ }
    const at = new Date().toISOString(), undos = [];
    for (const id of ids) if (!clOf({ id }).sent) undos.push(await clSet(id, { sent: at, by, at: '' }));
    HIST.push({ label: plural(ids.length, 'claim') + ' sent to legal', undo: async () => { for (const u of undos.reverse()) await u(); } });
    state.picked = [];
    toastUndo(plural(ids.length, 'claim') + ' marked as sent to legal.'); render(true);
  },
});
// Another PageProof tab changed a claim: read them again.
api.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.fcChanged && ch.fcChanged.newValue && ch.fcChanged.newValue.what === 'claims') FC.meta.get('claims').then(x => { PP_CLAIMS = x || {}; }).catch(() => {}); });

// 2026-12-16 (Ben): pressing Stolen asks three quick questions before the copy moves to Stolen.
// 1. Is the full page evidence captured? Yes, or "Capture it now" (opens the page to capture).
// 2. Is the evidence report (that shows it came from PageProof) on the case? Yes, or "Make the
//    report". 3. Is the Compare video on the case? Yes, or "Make the video" (Compare opens, lines
//    the two pictures up and records it by itself). Yes on all three and the copy moves to Stolen.
// Nothing else: no "sent to legal" step, marking Stolen means it has gone to legal. Cancel (or
// Esc) leaves the copy where it was. Resolves true (go ahead) or false (cancelled).
const ST_HAND = new Set();   // you said Yes to "captured?" with no capture PageProof knows of
async function stHave(c) {
  const got = await api.storage.local.get(['log', 'fcReports', 'fcCmpVideos']).catch(() => ({}));
  const urls = [c.url, ...(c.alts || []), c.rp && c.rp.post].filter(Boolean);
  const cap = urls.map(u => PP_CHECKS.captureOf(got.log || [], u)).find(Boolean) || c.packAt || null;
  const keys = new Set(urls.map(u => FC.pageKey(u)));
  const rep = (got.fcReports || []).filter(r => r.url && keys.has(FC.pageKey(r.url)) && (!r.photo || !c.photoName || r.photo === c.photoName)).pop();
  const vid = (got.fcCmpVideos || {})[c.id];
  return { 1: cap, 2: rep && rep.at, 3: vid && vid.at };
}
const ST_STEPS = {
  1: { q: 'Is the full page evidence captured?', seen: 'PageProof has a saved capture', go: 'Capture it now' },
  2: { q: 'Is the evidence report on the case?', line: 'The PageProof evidence report shows where this copy was found and that PageProof found it.', seen: 'PageProof made a report', go: 'Make the report' },
  3: { q: 'Is the Compare video on the case?', line: 'The short video from Compare: the copy fades in over your client\'s photo and lines up.', seen: 'PageProof made the video', go: 'Make the video' },
};
function stolenAsk(c) {
  if (globalThis.PP_STOLEN_ASK_YES) return Promise.resolve(true);   // the automatic checks only (tests/app/h.js)
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'pp-ask stolenask';
    d.style.cssText = 'border:1px solid var(--line);border-radius:16px;padding:22px;background:var(--surface);color:var(--ink);box-shadow:0 20px 60px rgba(0,0,0,.35)';
    document.body.appendChild(d);
    let step = 1, note = '', busy = false, done = false, last = {};
    const who = isSoc(c) && c.acct ? c.acct.handle : siteShown(c.site);
    const when = t => { const x = new Date(t); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
    const draw = async () => {
      const h = await stHave(c);
      if (done) return;
      last = h;
      const S = ST_STEPS[step], have = h[step];
      d.innerHTML = `<form method="dialog" style="display:flex;flex-direction:column;gap:12px;width:min(480px,86vw)">
        <span class="muted" style="font-size:13px">Step ${step} of 3 · before it moves to Stolen</span>
        <b style="font-size:18px">${S.q}</b>
        <span class="muted" style="font-size:13.5px;overflow-wrap:anywhere">${S.line ? S.line : who}</span>
        ${have ? `<span><span class="sx-tag ok">✓ ${S.seen} ${esc(when(have))}</span></span>` : ''}${note ? `<span style="font-size:13.5px">${note}</span>` : ''}
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px">
          <button value="cancel" type="submit" class="btn">Cancel</button>
          ${step > 1 ? '<button type="button" class="btn" id="stBack">Back</button>' : ''}
          <button value="go" type="button" class="btn${have ? '' : ' primary'}" id="stGo"${busy ? ' disabled' : ''}>${S.go}</button>
          <button type="button" class="btn${have ? ' primary' : ''}" id="stYes">Yes</button></div></form>`;
      d.querySelector('#stGo').addEventListener('click', go);
      d.querySelector('#stYes').addEventListener('click', yes);
      if (d.querySelector('#stBack')) d.querySelector('#stBack').addEventListener('click', back);
      (d.querySelector(have ? '#stYes' : '#stGo') || d).focus();
    };
    // Yes and Back change the question in place (the dialog stays open); Yes on the last one is done.
    function yes() {
      if (busy) return;
      if (step === 3) return finish(true);
      if (step === 1 && !last[1]) ST_HAND.add(c.id);
      step++; note = ''; draw();
    }
    function back() {
      if (busy || step < 2) return;
      if (step === 2) ST_HAND.delete(c.id);
      step--; note = ''; draw();
    }
    function finish(go) {
      if (done) return;
      done = true;
      api.storage.onChanged.removeListener(watch);
      if (d.open) d.close();
      d.remove();
      if (!go) ST_HAND.delete(c.id);
      resolve(go);
    }
    async function go() {
      if (busy) return;
      if (step === 1) {
        busy = true; note = 'Opening the page…'; draw();
        try { await captureCopy(c); note = 'The page opened in a new tab. Save the evidence pack there (the evidence report is saved with it), then come back here and press Yes.'; }
        catch (e) { note = 'The page could not be opened: ' + esc(e.message || e); }
        busy = false; draw(); return;
      }
      if (step === 3) {
        busy = true; note = 'Opening Compare…'; draw();
        const ok = await compareCopy(c, true).catch(() => false);
        note = ok ? 'Compare opened in a new tab. It lines the two pictures up and saves the video to your Downloads by itself (about 15 seconds). Add it to the case, then come back here and press Yes.' : 'Compare could not open with their picture. Open Compare from the copy, press Make a video there, then press Yes.';
        busy = false; draw(); return;
      }
      const caseNo = await PP_EVIDENCE.ask();
      if (caseNo === null) return;
      busy = true; note = 'Making the evidence report…'; draw();
      const name = await matchReport(c, caseNo).catch(() => null);
      note = name ? 'Saved <b>' + esc(name) + '</b> to your Downloads. Add it to the case, then press Yes.' : 'The report could not be made. Try again, or press Yes if the case already has one.';
      busy = false; draw();
    }
    // A capture saved, a report made or a video recorded in another tab while this is open: show it.
    const watch = (ch, area) => { if (area === 'local' && (ch.log || ch.fcReports || ch.fcCmpVideos)) draw(); };
    api.storage.onChanged.addListener(watch);
    d.addEventListener('keydown', e => e.stopPropagation());
    d.addEventListener('close', () => finish(false));   // Cancel or Esc
    draw().then(() => d.showModal());
  });
}
// After a Stolen answer is saved: "Yes, it's captured" with no capture PageProof knew of takes the
// copy off the Waiting for a capture list (the same as "Captured another way").
async function stolenSaved(ids) {
  for (const id of ids) if (ST_HAND.has(id)) { ST_HAND.delete(id); await FC.markCaptured(id, 'hand').catch(() => {}); }
}
