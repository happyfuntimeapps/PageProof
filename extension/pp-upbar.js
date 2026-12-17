// The "update available" bar (2026-12-16, Ben's picks 1-8 of the update bar sheet).
//
// PageProof only READS one small file on the public PageProof downloads page (updates.json, written
// by tools/release.py: the newest version, what each version changed and which were important).
// It never downloads PageProof, never writes into its own folder and never updates itself
// (Windows Defender flagged a self-updater in 4.2: never again). The person double-clicks
// Update-PageProof.cmd (Update-PageProof.command on a Mac), which does the update as before.
//
//  1. a bar above the top bar on every page of app.html: blue = a new version is out,
//  2. "Show me how": the steps and a drawing of the Documents › PageProof folder,
//  3. green "Finish update" once the update file has put the new files in (PageProof reads its
//     own manifest.json from the folder): it restarts PageProof (runtime.reload, the same as the
//     Reload button on the extensions page); nothing is written,
//  4. the same note at the top of the toolbar pop-up,
//  5. "Later" hides it until 6 AM tomorrow,
//  6. yellow when 3 or more versions behind ("Tomorrow" instead of "Later"),
//  7. red when a newer version is marked important (no Later),
//  8. "What's new": every version newer than the one installed.
// Background: looks every 2 hours and at browser start (alarm ppUpBar). Pages look again when the
// saved answer is older than that. The answer is kept in storage as ppUpBar.
const PP_UPBAR = (() => {
  const api = globalThis.ppApi || globalThis.browser || globalThis.chrome;
  const URLS = ['https://raw.githubusercontent.com/happyfuntimeapps/downloads/main/updates.json',
    'https://github.com/happyfuntimeapps/downloads/raw/main/updates.json'];
  const VTXT = 'https://raw.githubusercontent.com/happyfuntimeapps/downloads/main/version.txt';
  const EVERY = 2 * 60 * 60 * 1000;
  // PP_OS is a const of pp-guard.js, so it is not on globalThis: ask for it by name (bug check 2026-12-16:
  // a Mac was told to double-click the Windows file).
  const mac = typeof PP_OS !== 'undefined' && !!PP_OS.mac;
  const FILE = mac ? 'Update-PageProof.command' : 'Update-PageProof.cmd';
  const vt = v => String(v || '0').split('.').map(n => parseInt(n, 10) || 0).concat([0, 0, 0]).slice(0, 3);
  const newer = (a, b) => { const x = vt(a), y = vt(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  const ok = v => /^\d+\.\d+(\.\d+)?$/.test(String(v || '').trim());
  const mine = () => { try { return api.runtime.getManifest().version; } catch (e) { return '0'; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  async function get(url, ms = 15000) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { const r = await fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store', signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); }
    finally { clearTimeout(t); }
  }
  // updates.json = { latest: "4.149.0", versions: [{ v, day, important?, items: [[title, news], ...] }, ...] } newest first.
  function tidy(j) {
    const list = (Array.isArray(j && j.versions) ? j.versions : []).filter(e => e && ok(e.v)).slice(0, 60).map(e => ({
      v: String(e.v), day: String(e.day || '').slice(0, 20), important: String(e.important || '').slice(0, 300),
      items: (Array.isArray(e.items) ? e.items : []).slice(0, 20).map(i => [String(i[0] || '').slice(0, 200), String(i[1] || '').slice(0, 600)])
    }));
    const latest = ok(j && j.latest) ? String(j.latest) : list[0] ? list[0].v : '';
    return { latest, list };
  }
  // Looks on the downloads page and keeps the answer. Never throws.
  async function check() {
    let out = null, err = '';
    for (const u of URLS) {
      try { const t = tidy(JSON.parse(await get(u))); if (t.latest) { out = t; break; } } catch (e) { err = String(e && e.message || e).slice(0, 120); }
    }
    if (!out) { // only the version number (a downloads page from before updates.json)
      try { const v = (await get(VTXT)).trim(); if (ok(v)) out = { latest: v, list: [] }; } catch (e) { err = err || String(e && e.message || e).slice(0, 120); }
    }
    const prev = (await api.storage.local.get('ppUpBar')).ppUpBar || {};
    const now = Date.now();
    const keep = out ? { at: now, latest: out.latest, list: out.list.filter(e => newer(e.v, mine())).slice(0, 40), err: '' }
      : { ...prev, at: prev.at || 0, tried: now, err: err || 'no answer' };
    await api.storage.local.set({ ppUpBar: keep });
    return keep;
  }
  // The version that sits in PageProof's folder right now. After the update file has run it is
  // newer than the one the browser is running, until PageProof restarts.
  async function disk() {
    try { const r = await fetch(api.runtime.getURL('manifest.json') + '?t=' + Date.now(), { cache: 'no-store' }); const v = (await r.json()).version; return ok(v) ? v : ''; }
    catch (e) { return ''; }
  }
  // "17 Dec 2026" (how the release writes the day) as a time here, 0 when it can't be read.
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function dayOf(t) { const m = /^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})$/.exec(String(t || '').trim()), mo = m ? MON.indexOf(m[2].toLowerCase()) : -1; return mo < 0 ? 0 : new Date(+m[3], mo, +m[1]).getTime(); }
  // What to show: null (nothing), or { kind: 'ready' | 'info' | 'warn' | 'bad', ... }.
  function view(st, later, onDisk, now = Date.now()) {
    const have = mine();
    if (onDisk && newer(onDisk, have)) return { kind: 'ready', have, latest: onDisk };
    if (!st || !ok(st.latest) || !newer(st.latest, have)) return null;
    const list = (st.list || []).filter(e => newer(e.v, have) && !newer(e.v, st.latest));
    const behind = Math.max(1, list.length);
    const imp = list.find(e => e.important);
    // Picks 2026-12-17 (4): yellow counts days, not updates. Three small updates in one morning
    // used to turn it yellow by lunch. Now: 3 days since the oldest update you don't have yet.
    // (A list without days, from an older downloads page, keeps the old count of 3 updates.)
    const first = list.length ? dayOf(list[list.length - 1].day) : 0;
    const days = first ? Math.max(0, Math.floor((now - first) / 864e5)) : -1;
    const kind = imp ? 'bad' : (days >= 0 ? days >= 3 : behind >= 3) ? 'warn' : 'info';
    if (kind !== 'bad' && later && later.until > now) return null;
    return { kind, have, latest: st.latest, behind, days, list, why: imp ? imp.important : '' };
  }
  // 6 AM tomorrow, the person's own time.
  function tomorrow(now = Date.now()) { const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(6, 0, 0, 0); return d.getTime(); }

  const IC = {
    up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    ok: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
    ex: '<svg viewBox="0 0 24 24"><path d="M12 7v6M12 17h.01"/></svg>'
  };
  const CSS = `
.ppub{display:flex;align-items:center;gap:14px;padding:11px 28px;background:var(--accent-soft,#DCEBF7);border-bottom:1px solid color-mix(in srgb,var(--accent,#005E99) 45%,transparent);color:var(--ink,#22252E);font-size:14px;line-height:1.45;position:relative;flex-wrap:wrap}
.ppub::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--accent,#005E99)}
.ppub .ppub-ic{width:26px;height:26px;border-radius:50%;background:var(--accent,#005E99);display:grid;place-items:center;flex:none}
.ppub .ppub-ic svg{width:15px;height:15px;stroke:#fff;fill:none;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.ppub .ppub-t{flex:1 1 420px;min-width:0}.ppub b{font-weight:600}.ppub .ppub-m{color:var(--muted,#50566F)}
.ppub code{font:600 13px var(--f-mono,ui-monospace,Consolas,monospace);background:color-mix(in srgb,var(--ink,#000) 8%,transparent);padding:2px 6px;border-radius:4px}
.ppub button{border:0;border-radius:6px;padding:7px 10px;font:600 13.5px inherit;font-family:inherit;cursor:pointer;background:transparent;color:var(--accent,#005E99)}
.ppub button.ppub-go{background:var(--accent-btn,var(--accent,#005E99));color:#fff;padding:7px 14px}
.ppub button:focus-visible{outline:2px solid var(--accent,#005E99);outline-offset:2px}
.ppub.ready{background:var(--ok-soft,#E3F5EE);border-bottom-color:color-mix(in srgb,var(--ok,#11795A) 45%,transparent)}.ppub.ready::before,.ppub.ready .ppub-ic{background:var(--ok,#11795A)}.ppub.ready button.ppub-go{background:#0B8A45}
.ppub.warn{background:var(--warn-soft,#FDF1DE);border-bottom-color:color-mix(in srgb,var(--warn,#A35A06) 45%,transparent)}.ppub.warn::before,.ppub.warn .ppub-ic{background:var(--warn,#A35A06)}.ppub.warn button{color:var(--warn,#A35A06)}
.ppub.bad{background:var(--bad-soft,#FCE8EB);border-bottom-color:color-mix(in srgb,var(--bad,#BF2A3F) 45%,transparent)}.ppub.bad::before,.ppub.bad .ppub-ic{background:var(--bad,#BF2A3F)}.ppub.bad button{color:var(--bad,#BF2A3F)}
.ppub-x{display:flex;gap:28px;flex-wrap:wrap;padding:16px 28px 18px 68px;background:var(--accent-soft,#DCEBF7);border-bottom:1px solid color-mix(in srgb,var(--accent,#005E99) 45%,transparent);color:var(--ink,#22252E);font-size:14px}
.ppub-x.warn{background:var(--warn-soft,#FDF1DE)}.ppub-x.bad{background:var(--bad-soft,#FCE8EB)}
.ppub-x ol{margin:0;padding-left:20px;line-height:1.9}.ppub-x .ppub-m{color:var(--muted,#50566F);margin-top:8px}
.ppub-x h4{margin:0 0 6px;font-size:12.5px;font-weight:600;color:var(--muted,#50566F);text-transform:uppercase;letter-spacing:.04em}
.ppub-x ul{margin:0 0 10px;padding-left:18px;line-height:1.7}
.ppub-pic{width:440px;max-width:100%;flex:none;background:var(--surface,#fff);border:1px solid var(--line,#D9DCE5);border-radius:8px;overflow:hidden;font-size:13px}
.ppub-pic div{display:flex;align-items:center;gap:10px;padding:6px 12px}
.ppub-pic .ppub-tb{background:var(--sunk,#EDEFF4);color:var(--muted,#50566F);border-bottom:1px solid var(--line,#D9DCE5)}
.ppub-pic .ppub-hl{background:color-mix(in srgb,var(--accent,#005E99) 25%,transparent);outline:1px solid var(--accent,#005E99)}
.ppub-pic i{width:18px;height:14px;border-radius:2px;background:#E8B84A;flex:none}.ppub-pic i.f{width:15px;height:17px;background:#2b2b2b;border:1px solid #888}
.ppub-pic span.r{margin-left:auto;color:var(--accent,#005E99);font-weight:600}
.ppub-pop{margin:0 14px 10px;border-radius:10px;padding:10px 12px;background:var(--accent-soft,#DCEBF7);border:1px solid color-mix(in srgb,var(--accent,#005E99) 50%,transparent);font-size:13px;line-height:1.4;color:var(--ink,#22252E);display:flex;gap:10px;align-items:flex-start}
.ppub-pop .ppub-ic{width:22px;height:22px;border-radius:50%;background:var(--accent,#005E99);display:grid;place-items:center;flex:none;margin-top:1px}
.ppub-pop .ppub-ic svg{width:13px;height:13px;stroke:#fff;fill:none;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.ppub-pop button{border:0;background:none;padding:0;color:var(--accent,#005E99);font:600 13px inherit;font-family:inherit;cursor:pointer}
.ppub-pop button.ppub-go{display:block;margin-top:6px;background:#0B8A45;color:#fff;border-radius:6px;padding:6px 12px}
.ppub-pop.ready{background:var(--ok-soft,#E3F5EE);border-color:color-mix(in srgb,var(--ok,#11795A) 50%,transparent)}.ppub-pop.ready .ppub-ic{background:var(--ok,#11795A)}
.ppub-pop.warn{background:var(--warn-soft,#FDF1DE);border-color:color-mix(in srgb,var(--warn,#A35A06) 50%,transparent)}.ppub-pop.warn .ppub-ic{background:var(--warn,#A35A06)}.ppub-pop.warn button{color:var(--warn,#A35A06)}
.ppub-pop.bad{background:var(--bad-soft,#FCE8EB);border-color:color-mix(in srgb,var(--bad,#BF2A3F) 50%,transparent)}.ppub-pop.bad .ppub-ic{background:var(--bad,#BF2A3F)}.ppub-pop.bad button{color:var(--bad,#BF2A3F)}`;

  const where = 'Documents › PageProof';
  const behindWords = v => v.days >= 3 ? v.days + ' days' : v.behind + ' updates';
  function line(v) {
    const f = `<code>${FILE}</code>`;
    if (v.kind === 'ready') return `<b>Almost done:</b> the new files (${esc(v.latest)}) are in. Press <b>Finish update</b> to switch over. It takes about 5 seconds and everything running carries on.`;
    if (v.kind === 'bad') return `<b>Important update: ${esc(v.latest)}${v.why ? ' ' + esc(v.why.replace(/^[^a-z0-9]+/i, '').replace(/[.!]?$/, '.')) : '.'}</b> Please stop and double-click ${f} in ${where} now, then come back here.`;
    if (v.kind === 'warn') return `<b>You're ${behindWords(v)} behind (${esc(v.have)}, newest is ${esc(v.latest)}).</b> Please double-click ${f} in ${where} today, then come back here.`;
    return `<b>A new PageProof is ready: ${esc(v.latest)}</b> <span class="ppub-m">(you have ${esc(v.have)}${v.behind > 1 ? ', ' + v.behind + ' updates waiting' : ''})</span>. Double-click ${f} in ${where}, then come back here.`;
  }
  function how() {
    const steps = mac
      ? ['Open <b>Finder</b>.', 'Click <b>Documents</b>, then open the <b>PageProof</b> folder.', `Double-click <b>${FILE}</b>. A Terminal window opens, works for about 30 seconds and says when it's done.`, 'Come back to PageProof. This bar turns green: press <b>Finish update</b>.']
      : ['Open <b>File Explorer</b> (the yellow folder on the taskbar).', 'Click <b>Documents</b>, then open the <b>PageProof</b> folder.', `Double-click <b>${FILE}</b>. A black window opens, works for about 30 seconds and closes by itself.`, 'Come back to PageProof. This bar turns green: press <b>Finish update</b>.'];
    return `<div><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol><div class="ppub-m">Your saved work, lists and settings are never touched. Searching picks up where it left off.<br>No ${FILE} in that folder? Get it from the <a href="https://github.com/happyfuntimeapps/downloads" target="_blank" rel="noopener">PageProof downloads page</a>.</div></div>
<div class="ppub-pic" aria-hidden="true"><div class="ppub-tb">Documents › PageProof</div><div><i></i>Install</div><div><i></i>problems</div><div class="ppub-hl"><i class="f"></i>${FILE}<span class="r">double-click</span></div><div><i style="background:#fff;border:1px solid #ccc"></i>pageproof-settings.json</div></div>`;
  }
  function news(v) {
    return v.list.filter(e => e.items.length).map(e => `<div><h4>What's new in ${esc(e.v)}${e.day ? ' · ' + esc(e.day) : ''}</h4><ul>${e.items.map(i => `<li><b>${esc(i[0])}.</b> ${esc(i[1])}</li>`).join('')}</ul></div>`).join('') || '<div>No notes for this version.</div>';
  }

  // Read at once: the page may tidy its address before the bar is put in.
  const askedHow = typeof location !== 'undefined' && /[?&]uphow=1/.test(location.hash);
  let disked = '', open = '', host = null, compact = false, timer = null;
  async function draw() {
    if (!host) return;
    const s = await api.storage.local.get(['ppUpBar', 'ppUpLater']);
    const v = view(s.ppUpBar, s.ppUpLater, disked);
    host.hidden = !v;
    if (!v) { host.innerHTML = ''; return; }
    const cls = v.kind === 'info' ? '' : v.kind;
    const ic = v.kind === 'ready' ? IC.ok : v.kind === 'bad' ? IC.ex : IC.up;
    if (compact) {
      host.innerHTML = `<div class="ppub-pop ${cls}" role="status"><span class="ppub-ic">${ic}</span><div>${v.kind === 'ready'
        ? `<b>Almost done:</b> the new files (${esc(v.latest)}) are in.<button class="ppub-go" data-ub="finish">Finish update</button>`
        : v.kind === 'bad' ? `<b>Important update ${esc(v.latest)}.</b> Double-click ${FILE} in ${where} now. <button data-ub="howfull">Show me how</button>`
          : v.kind === 'warn' ? `<b>You're ${behindWords(v)} behind.</b> Double-click ${FILE} in ${where} today. <button data-ub="howfull">Show me how</button>`
            : `<b>New PageProof ${esc(v.latest)} is ready.</b> Double-click ${FILE} in ${where}. <button data-ub="howfull">Show me how</button>`}</div></div>`;
      return;
    }
    const hasNews = v.list && v.list.some(e => e.items.length);
    const btns = v.kind === 'ready' ? '<button class="ppub-go" data-ub="finish">Finish update</button>'
      : (hasNews ? `<button data-ub="news">${open === 'news' ? 'Hide what\'s new' : 'What\'s new'}</button>` : '')
        + `<button data-ub="how">${open === 'how' ? 'Hide how' : 'Show me how'}</button>`
        + (v.kind === 'bad' ? '' : `<button data-ub="later" title="Hide until tomorrow morning">${v.kind === 'warn' ? 'Tomorrow' : 'Later'}</button>`);
    const extra = v.kind === 'ready' || !open ? '' : `<div class="ppub-x ${cls}"${open === 'news' ? ' style="display:block"' : ''}>${open === 'how' ? how() : news(v)}</div>`;
    host.innerHTML = `<div class="ppub ${cls}" role="status"><span class="ppub-ic">${ic}</span><span class="ppub-t">${line(v)}</span>${btns}</div>${extra}`;
  }
  async function act(a) {
    if (a === 'finish') { try { api.runtime.reload(); } catch (e) { /* the Reload button on the extensions page does the same */ } return; }
    if (a === 'later') { await api.storage.local.set({ ppUpLater: { until: tomorrow(), at: Date.now() } }); open = ''; return draw(); }
    if (a === 'howfull') { api.tabs.create({ url: api.runtime.getURL('app.html#home?uphow=1') }); try { window.close(); } catch (e) { /* not a pop-up */ } return; }
    open = open === a ? '' : a; draw();
  }
  async function look() {
    disked = await disk();
    const st = (await api.storage.local.get('ppUpBar')).ppUpBar;
    if (!st || Date.now() - Math.max(st.at || 0, st.tried || 0) > EVERY + 15 * 60 * 1000) await check().catch(() => {});
    draw();
  }
  // Puts the bar into a page: the full bar above the top bar of app.html, or the small note in the pop-up.
  function mount(el, small) {
    if (!el || host) return;
    host = el; compact = !!small;
    if (!document.getElementById('ppubCss')) { const s = document.createElement('style'); s.id = 'ppubCss'; s.textContent = CSS; document.head.appendChild(s); }
    if (askedHow) open = 'how';
    host.addEventListener('click', e => { const b = e.target.closest('[data-ub]'); if (b) { e.preventDefault(); act(b.dataset.ub); } });
    api.storage.onChanged.addListener(ch => { if (ch.ppUpBar || ch.ppUpLater) draw(); });
    window.addEventListener('hashchange', () => { if (/[?&]uphow=1/.test(location.hash)) { open = 'how'; draw(); } });
    look();
    // Notices the new files soon after the update file has run (only reads PageProof's own manifest.json).
    if (!small) {
      timer = setInterval(() => { if (!document.hidden) disk().then(v => { if (v !== disked) { disked = v; draw(); } }); }, 20000);
      window.addEventListener('focus', () => disk().then(v => { if (v !== disked) { disked = v; draw(); } }));
    }
  }
  return { check, disk, view, tomorrow, newer, mount, draw, URLS, FILE, _set: d => { disked = d; return draw(); } };
})();

// Pages: the bar goes above the top bar of the full PageProof page (app.html), or under the
// heading of the toolbar pop-up. The background (no document) only checks.
if (typeof document !== 'undefined') {
  const go = () => {
    const top = document.querySelector('.main > header.top');
    if (top) { const d = document.createElement('div'); d.id = 'upbar'; d.hidden = true; top.before(d); PP_UPBAR.mount(d, false); return; }
    const head = document.querySelector('body.popup .mhead');
    if (head) { const d = document.createElement('div'); d.id = 'upbar'; d.hidden = true; head.after(d); PP_UPBAR.mount(d, true); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
}
