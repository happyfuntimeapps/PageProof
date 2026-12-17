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
    // 2026-12-16 (Ben's pick 1): "Make all 3 for me" makes the missing ones in a row, here.
    let all = null;   // { st: {1,2,3: 'have'|'skip'|'wait'|'run'|'ok'|'bad'}, why, stop }
    const who = isSoc(c) && c.acct ? c.acct.handle : siteShown(c.site);
    const when = t => { const x = new Date(t); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
    const draw = async () => {
      const h = await stHave(c);
      if (done) return;
      last = h;
      if (all) { d.innerHTML = stAllHtml(all, who); stAllBind(); return; }
      const S = ST_STEPS[step], have = h[step];
      const miss = [1, 2, 3].filter(k => !h[k]).length;
      const ph = typeof FCD !== 'undefined' && FCD && FCD.photos ? FCD.photos.get(c.photo) : null;
      const notOurs = ph && ph.notOurs ? `<span class="xdwarn" style="font-size:13.5px">Careful: you said this photo is ${esc(ph.notOurs)}'s (it is in both clients' folders).</span>` : '';
      d.innerHTML = `<form method="dialog" style="display:flex;flex-direction:column;gap:12px;width:min(480px,86vw)">
        <span class="muted" style="font-size:13px">Step ${step} of 3 · before it moves to Stolen</span>
        <b style="font-size:18px">${S.q}</b>${step === 1 ? notOurs : ''}
        <span class="muted" style="font-size:13.5px;overflow-wrap:anywhere">${S.line ? S.line : who}</span>
        ${have ? `<span><span class="sx-tag ok">✓ ${S.seen} ${esc(when(have))}</span></span>` : ''}${note ? `<span style="font-size:13.5px">${note}</span>` : ''}
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px">
          <button value="cancel" type="submit" class="btn">Cancel${stKey('Esc')}</button>
          ${step > 1 ? '<button type="button" class="btn" id="stBack">Back</button>' : ''}
          ${step === 1 && miss ? `<button type="button" class="btn" id="stAll"${busy ? ' disabled' : ''} title="PageProof saves the capture, makes the report and records the video one after another, then marks it Stolen">${miss === 3 ? 'Make all 3 for me' : 'Make the missing ' + miss + ' for me'}${stKey('A')}</button>` : ''}
          <button value="go" type="button" class="btn${have ? '' : ' primary'}" id="stGo"${busy ? ' disabled' : ''}>${S.go}${have ? '' : stKey('Enter')}</button>
          <button type="button" class="btn${have ? ' primary' : ''}" id="stYes">Yes${stKey('Y')}</button></div></form>`;
      d.querySelector('#stGo').addEventListener('click', go);
      if (d.querySelector('#stAll')) d.querySelector('#stAll').addEventListener('click', makeAll);
      d.querySelector('#stYes').addEventListener('click', yes);
      if (d.querySelector('#stBack')) d.querySelector('#stBack').addEventListener('click', back);
      (d.querySelector(have ? '#stYes' : '#stGo') || d).focus();
    };
    function stAllBind() {
      const b = id => d.querySelector(id);
      if (b('#stStop')) b('#stStop').addEventListener('click', () => { all.stop = true; draw(); });
      if (b('#stHand')) b('#stHand').addEventListener('click', () => { all = null; step = [1, 2, 3].find(k => !last[k]) || 3; note = ''; draw(); });
      if (b('#stCancel')) b('#stCancel').addEventListener('click', () => finish(false));
      (b('#stStop') || b('#stHand') || d).focus();
    }
    async function makeAll() {
      if (busy || all) return;
      const h = await stHave(c);
      const need = k => !h[k];
      let caseNo = '';
      if (need(2) || need(1)) { caseNo = await PP_EVIDENCE.ask('Case number for the capture and the report'); if (caseNo === null) return; }
      let collector = (await getName().catch(() => '')) || '';
      if (need(1) && !collector) { collector = await stAskName(); if (!collector) return; await api.storage.local.set({ lastCase: { ...(((await api.storage.local.get('lastCase')).lastCase) || {}), collector } }).catch(() => {}); }
      all = { st: { 1: need(1) ? 'wait' : 'have', 2: need(2) ? 'wait' : 'have', 3: need(3) ? 'wait' : 'have' }, why: '', stop: false };
      busy = true; draw();
      const back = async () => { try { const me = await api.tabs.getCurrent(); if (me) await api.tabs.update(me.id, { active: true }); } catch (e) { /* stays */ } };
      const fail = async (k, why) => { all.st[k] = 'bad'; all.why = why; busy = false; await back(); draw(); };
      const run = {
        1: async () => {
          const url = await capPrep(c), batch = 'st' + Date.now();
          const r = await api.runtime.sendMessage({ type: 'captureQueued', url, batch, idx: 0, caseNo, collector }).catch(e => ({ ok: false, error: String(e && e.message || e) }));
          const m = r && r.ok ? await cqWait(batch, 0, 5 * 60000) : { ok: false, problem: (r && r.error) || 'the page could not be captured' };
          await back();
          if (!m.ok) return String(m.problem || m.error || 'the capture was not saved').replace(/\.$/, '');
          await FC.markCaptured(c.id).catch(() => {});
          if (typeof PP_STATS !== 'undefined') PP_STATS.add('stolenAll.capture');
          return '';
        },
        2: async () => (await matchReport(c, caseNo).catch(() => null)) ? '' : 'the evidence report could not be made',
        3: async () => {
          const t0 = new Date().toISOString();
          const tab = await compareCopy(c, true);
          if (!tab) return 'Compare could not open with their picture';
          const got = await stVideoWait(c.id, t0, 3 * 60000);
          // Compare could not line them up: its tab stays open so you can do it by hand there.
          if (got !== 'nofit' && tab && tab.id != null) setTimeout(() => api.tabs.remove(tab.id).catch(() => {}), 2500);
          await back();
          return got === true ? '' : got === 'nofit' ? 'Compare could not line the two pictures up by itself, so no video was made. Compare is still open in its tab: drag the copy into place there and press Make a video' : 'the Compare video was not saved within 3 minutes';
        },
      };
      for (const k of [1, 2, 3]) {
        if (all.st[k] !== 'wait') continue;
        if (all.stop) { busy = false; all = null; step = k; note = 'Stopped. Carry on by hand from here.'; draw(); return; }
        all.st[k] = 'run'; draw();
        let why = '';
        try { why = await run[k](); } catch (e) { why = String((e && e.message) || e); }
        if (done) return;
        if (why) return fail(k, why);
        all.st[k] = 'ok'; draw();
      }
      busy = false;
      if (typeof PP_STATS !== 'undefined') PP_STATS.add('stolenAll.done');
      finish(true);
    }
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
    const watch = (ch, area) => {
      if (area !== 'local') return;
      // Picks 2026-12-17 (3): Compare could not line them up, so it made no video. Say so here.
      const f = ch.fcCmpFail && ch.fcCmpFail.newValue;
      if (f && f.id === c.id && !all && step === 3) { note = '<b>No video was made.</b> PageProof could not line the two pictures up by itself. Compare is still open in its tab: drag their copy into place there, press <b>Make a video</b>, then come back and press Yes.'; draw(); return; }
      if (ch.log || ch.fcReports || ch.fcCmpVideos) draw();
    };
    api.storage.onChanged.addListener(watch);
    // Picks 2026-12-17 (6): the keys shown on the buttons. Y = Yes, A = Make all 3 (Enter and Esc are the browser's own).
    d.addEventListener('keydown', e => {
      e.stopPropagation();
      if (all || busy || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '')) return;
      const k = (e.key || '').toLowerCase();
      if (k === 'y') { e.preventDefault(); yes(); }
      else if (k === 'a' && d.querySelector('#stAll')) { e.preventDefault(); makeAll(); }
    });
    d.addEventListener('cancel', e => { if (all && busy) e.preventDefault(); });   // Esc waits while making
    d.addEventListener('close', () => finish(false));   // Cancel or Esc
    // Bug check 2026-12-16: a box that opens puts the keys on its first button, which is Cancel, so
    // Enter right after pressing Stolen cancelled. Once open, the keys go where draw() meant them.
    draw().then(() => { if (done) return; d.showModal(); const b = d.querySelector(all ? '#stStop' : last[step] ? '#stYes' : '#stGo'); if (b) b.focus(); });
  });
}
// A small key hint on a button of the question box.
const stKey = k => `<kbd aria-hidden="true" style="margin-left:8px;padding:0 5px;border:1px solid currentColor;border-radius:4px;font:600 10.5px/1.6 inherit;opacity:.7">${k}</kbd>`;
// "Make all 3 for me": what the question box shows while PageProof makes them.
const ST_ALL_NAME = { 1: 'Full page capture', 2: 'Evidence report', 3: 'Compare video' };
function stAllHtml(A, who) {
  const word = { have: 'already done', skip: 'skipped', wait: 'waiting', run: { 1: 'capturing the page in its own tab…', 2: 'making the report…', 3: 'recording the video in Compare…' }, ok: 'saved', bad: 'not saved' };
  const row = k => { const s = A.st[k], w = s === 'run' ? word.run[k] : word[s];
    return `<div class="stal" data-st="${s}" style="display:flex;gap:10px;align-items:center"><span class="stdot ${s}" aria-hidden="true">${s === 'ok' || s === 'have' ? '✓' : s === 'bad' ? '!' : ''}</span><span><b>${ST_ALL_NAME[k]}</b> <span class="muted" style="font-size:13px">${esc(w)}</span></span></div>`; };
  const busy = Object.values(A.st).includes('run'), bad = Object.values(A.st).includes('bad');
  return `<form method="dialog" style="display:flex;flex-direction:column;gap:12px;width:min(500px,86vw)">
    <span class="muted" style="font-size:13px">Before it moves to Stolen · ${who}</span>
    <b style="font-size:18px">${bad ? 'One of them could not be made' : 'Making all 3 for you'}</b>
    <div class="stall" style="display:flex;flex-direction:column;gap:9px;border:1px solid var(--line);border-radius:10px;padding:12px 14px">${[1, 2, 3].map(row).join('')}</div>
    <span class="muted" style="font-size:13.5px">${bad ? 'Why: ' + esc(A.why) + '. The copy stays where it was. Do the rest by hand, or cancel.' : 'Leave this open, about 1 to 2 minutes. The page and Compare open in their own tabs and close by themselves; please don\'t switch tabs while the page is captured. It moves to Stolen by itself when all 3 are saved.'}</span>
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px">${busy ? `<button type="button" class="btn" id="stStop"${A.stop ? ' disabled' : ''}>${A.stop ? 'Stopping after this one…' : 'Stop after this one'}</button>` : bad ? '<button type="button" class="btn" id="stCancel">Cancel</button><button type="button" class="btn primary" id="stHand">Do the rest by hand</button>' : ''}</div></form>`;
}
// The Compare page notes the video it saved for this copy (fcCmpVideos); wait for a new one.
function stVideoWait(id, since, ms) {
  return new Promise(res => {
    const t = setTimeout(() => { api.storage.onChanged.removeListener(on); res(false); }, ms);
    function on(ch, area) {
      if (area !== 'local') return;
      const v = ch.fcCmpVideos && (ch.fcCmpVideos.newValue || {})[id], f = ch.fcCmpFail && ch.fcCmpFail.newValue;
      const got = v && v.at >= since ? true : f && f.id === id && f.at >= since ? 'nofit' : null;
      if (got) { clearTimeout(t); api.storage.onChanged.removeListener(on); res(got); }
    }
    api.storage.onChanged.addListener(on);
  });
}
// Your name goes in every evidence pack ("Collected by"); asked once if PageProof doesn't know it.
function stAskName() {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'pp-ask stname';
    d.style.cssText = 'border:1px solid var(--line);border-radius:16px;padding:22px;background:var(--surface);color:var(--ink);box-shadow:0 20px 60px rgba(0,0,0,.35)';
    d.innerHTML = '<form method="dialog" style="display:flex;flex-direction:column;gap:12px;min-width:min(420px,86vw)"><b style="font-size:18px">Your name</b><label style="display:flex;flex-direction:column;gap:6px;font-size:14px">Goes in the evidence pack as "Collected by".<input name="n" autocomplete="name" style="font:inherit;font-size:16px;padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:var(--surface);color:var(--ink)"></label><div style="display:flex;gap:8px;justify-content:flex-end"><button value="cancel" type="submit" class="btn">Cancel</button><button value="ok" type="submit" class="btn primary">Go on</button></div></form>';
    document.body.appendChild(d);
    const i = d.querySelector('input');
    d.addEventListener('keydown', e => e.stopPropagation());
    d.addEventListener('close', () => { const v = d.returnValue === 'ok' ? i.value.trim().slice(0, 80) : ''; d.remove(); resolve(v); });
    d.showModal(); i.focus();
  });
}
// After a Stolen answer is saved: "Yes, it's captured" with no capture PageProof knew of takes the
// copy off the Waiting for a capture list (the same as "Captured another way").
async function stolenSaved(ids) {
  for (const id of ids) if (ST_HAND.has(id)) { ST_HAND.delete(id); await FC.markCaptured(id, 'hand').catch(() => {}); }
}
