// Copies found › Credit search, Social media (Ben, 2026-12-31): results on social networks stand apart from
// websites, lead with who posted them, and Hide and Approve work on that account. Who posted it comes from
// the link, the network's public answer, or the post opened in a quiet tab, with the readers All copies uses
// (PP_SOCIAL, PP_REPOST and the limits in ui/fc-social.js). Nothing is answered for you.
const csNet = x => PP_SOCIAL.platform(x.site).name;
// The name written in a search title: "Rob Smith on X: ...", "Rob Smith (@rob) / X".
function csTitleName(x) {
  const t = PP_VIDEO.shown(x.title || ''), m = /^([^"\u201c:|]{2,60}?) on (?:X|Twitter|Instagram|Facebook|TikTok|Threads|LinkedIn|YouTube|Bluesky)(?=$|[:\s])/.exec(t) || /^([^"\u201c:|]{2,60}?) \(@[\w.\-]{2,40}\)/.exec(t);
  return m && !PP_VIDEO.listPage(x.url) ? m[1].trim() : '';
}
function csPosterOf(x) {
  const a = PP_VIDEO.acctOf(x), h = a ? a.handle : '', n = (a && a.name) || csTitleName(x), same = n && h && n.toLowerCase() === h.replace(/^@/, '').toLowerCase();
  return { a, h, name: same ? '' : n };
}
const csShort = (s, n = 24) => s.length > n ? s.slice(0, n - 1) + '…' : s;
// The list: the poster instead of only "x.com".
function csBy(o) {
  const { x } = o; if (!PP_SOCIAL.isSocial(x.site)) return esc(x.site);
  if (PP_VIDEO.listPage(x.url)) return esc(csNet(x)) + ', search page';
  const { h, name } = csPosterOf(x), who = [name, h].filter(Boolean).join(' ');
  return `${who ? esc(csShort(who, 44)) : 'Poster not known yet'} <span class="vs-m">on ${esc(csNet(x))}${x.rp ? `, ${x.rp.kind} of ${esc(x.rp.orig ? x.rp.orig.handle : 'another account')}` : csCredits(o) ? ', names your client' : ''} · </span>`;
}
// Does the post itself name the client? Read from the post's words and title, not from the poster's name.
function csCredits(o) {
  const { x, c } = o; if (c.photo) return '';
  const { name, h } = csPosterOf(x), t = (PP_VIDEO.shown(x.title || '').replace(name || '\u0000', ' ') + ' ' + (x.cap || '')).toLowerCase(), e = s => s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const a of PP_VIDEO.allHandles(c)) if ('@' + a.h.toLowerCase() !== h.toLowerCase() && new RegExp('(?<![\\w.])@' + e(a.h) + '(?![\\w]|\\.\\w)').test(t)) return '@' + a.h;
  return (c.names || []).find(n => n.length > 3 && new RegExp('(?<![\\p{L}\\p{N}])' + e(n) + '(?![\\p{L}\\p{N}])', 'u').test(t)) || '';
}
function csPoster(o) {
  const { x, c } = o, net = csNet(x), v = esc(o.v);
  if (PP_VIDEO.listPage(x.url)) return `<div class="cs-by" id="csBy"><h3>A search page on ${esc(net)}</h3><p class="vs-m">Many accounts' posts, so there is no one account to hide or approve. Open it to find the post, then use Put in the right page in the ⋯ menu.</p></div>`;
  const { a, h, name } = csPosterOf(x), busy = CS_AC.busy === o.v, cr = csCredits(o), link = a ? `<a href="${safeUrl(a.url)}" target="_blank" rel="noreferrer">${esc(h)}</a>` : '';
  const head = a || name ? `Posted by ${name ? esc(name) + ' ' : ''}${link}` : busy ? 'Finding who posted it…' : 'Who posted it is not known yet';
  const why = x.rp ? `${{ share: 'A share', reblog: 'A reblog', quote: 'A quote' }[x.rp.kind] || 'A repost'} of ${x.rp.origPost ? `<a href="${safeUrl(x.rp.origPost)}" target="_blank" rel="noreferrer">${esc(x.rp.orig ? x.rp.orig.handle : 'another account')}'s post</a>` : esc(x.rp.orig ? x.rp.orig.handle : 'another account') + "'s post"}${x.rp.orig && !c.photo && PP_VIDEO.isTheirs(c, x.rp.orig) ? ', your client' : ''}.` : '';
  return `<div class="cs-by" id="csBy"><h3>${head}</h3><p class="vs-m">${[why, cr ? `The post names ${esc(cr)}.` : '', a ? '' : name ? `The account's link is not known yet.` : ''].filter(Boolean).join(' ')}</p></div>`;
}
// Hide and Approve, for the account. Without one, a way to find it.
function csAcctBtns(o) {
  const { x, c } = o, v = esc(o.v), a = PP_VIDEO.acctOf(x), busy = CS_AC.busy === o.v; if (PP_VIDEO.listPage(x.url)) return '';
  if (!a) return `${c.photo ? '' : `<button class="btn kbtn" data-act="csacfind" data-v="${v}"${busy ? ' disabled' : ''} title="Opens the post in a quiet tab of this browser and reads who posted it">${busy ? 'Finding the account…' : 'Find the account'}</button><button class="btn kbtn" data-act="csacset" data-v="${v}">Put it in</button>`}`;
  const h = esc(csShort(a.handle));
  return `<button class="btn kbtn" data-act="cshide" data-v="${v}" title="Hides ${esc(a.handle)} on ${esc(csNet(x))} everywhere in PageProof. Other accounts still show.">${o.out === 'hidden' ? 'Hidden' : 'Hide'} ${h}</button><button class="btn kbtn" data-act="csok" data-v="${v}" aria-haspopup="menu" title="Only this account, not all of ${esc(csNet(x))}">Approve ${h} ▾</button>`;
}
const csAcctEdit = o => `<div class="vs-fped"><b>Who posted it</b><p class="vs-m">Type the @handle, or paste the link to their ${esc(csNet(o.x))} profile.</p>
  <div class="vs-chk"><input id="csAcIn" placeholder="@name or a link" aria-label="Who posted it" maxlength="300"><button class="btn primary" data-act="csacput" data-v="${esc(o.v)}">Save</button><button class="btn kbtn" data-act="csacset" data-v="${esc(o.v)}">Close</button></div></div>`;
const csSocTabs = P => `<div class="bigtabs" role="tablist" aria-label="Websites or social media">${[['web', 'Websites'], ['social', 'Social media']].map(([k, l]) => `<button role="tab" aria-selected="${VS.soc === k}" class="${VS.soc === k ? 'on' : ''}" data-act="cssoc" data-v="${k}">${l} <span class="n num">${P.tabs[k]}</span></button>`).join('')}</div>`;

// ---------------------------------------------------------------- finding who posted it
const CS_AC = { on: false, busy: '' };
const csRest = () => navigator.webdriver && !globalThis.PP_SWEEP_ON;      // the automatic checks never ask the real networks
// The post, opened in a quiet tab of your own browser: who posted it, and is it a share of another post?
async function csTabLook(id, k) {
  const x = (await PP_VIDEO.results(id)).items[k]; if (!x) return null;
  let a = PP_VIDEO.acctOf(x), tab = null, t = null; const more = { tab: 1 };
  PP_SOCIAL.halt.on = false;
  if (!a) {
    try { tab = await PP_SOCIAL.openQuiet(x.url); await new Promise(r => setTimeout(r, globalThis.PP_VIDEO_GAP != null ? 100 : 2500)); const [r] = await api.scripting.executeScript({ target: { tabId: tab.id }, func: readPostInTab }); const now = await api.tabs.get(tab.id).catch(() => tab); t = r && r.result ? PP_SOCIAL.fromTags(r.result, (now && now.url) || x.url) : null; }
    catch (e) { /* said below */ } finally { PP_SOCIAL.closeQuiet(tab); }
    a = (t && t.acct) || null; if (t && t.post && t.post.caption) more.cap = t.post.caption;
  }
  if (a) { const hit = vsHit(x), c = { url: x.url, site: x.site, acct: a, img: (hit && hit.img) || '', status: 'new' }; if (PP_REPOST.worth(c)) { const rp = await PP_REPOST.check(c).catch(() => null); if (rp && rp.state === 'repost') more.rp = { kind: rp.kind, orig: rp.orig || null, origPost: rp.origPost || '' }; } }
  await PP_VIDEO.saveAcct(id, k, a, more); try { PP_STATS.add('video.acct.tab' + (a ? '' : '.no')); } catch (e) { /* no stats */ }
  return a;
}
async function csAcctShow(v) {
  if (state.shown !== 'video' || state.vsTab !== 'review') return;
  const busy = document.querySelector('#rowMenu,dialog[open],.vs-fped') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  if (v === VS.sel && !busy) await render(true); else await csFill();
}
// Quietly, while this page is open: first the public answers, then what is left in a quiet tab, with the
// same limits as All copies (only with Keep searching on and in its hours, one page a minute).
async function csAcctQueue() {
  if (CS_AC.on || csRest()) return;
  CS_AC.on = true; const D3 = 3 * 864e5;
  try {
    for (;;) {
      if (state.shown !== 'video') break;
      const todo = [], tabs = [];
      for (const c of await PP_VIDEO.clients()) {
        const items = (await PP_VIDEO.results(c.id)).items, S = await PP_VIDEO.sift(c, items);
        for (const x of Object.values(items)) {
          if (!PP_SOCIAL.isSocial(x.site) || !['new', 'stolen'].includes(x.st) || (S.get(x.k) || {}).out || PP_VIDEO.listPage(x.url) || (x.ac && x.ac.hand)) continue;
          const a = PP_VIDEO.acctOf(x), old = !x.acAt || Date.now() - x.acAt > D3;
          if ((!a || (PP_SOCIAL.xIdOf(x.url) && !x.ac)) && old && !(globalThis.PP_PACE && PP_PACE.resting(x.url))) todo.push([c.id, x]);
          else if ((!a || PP_REPOST.worth({ site: x.site, url: x.url })) && (!x.acTab || (!a && Date.now() - x.acTab > 7 * 864e5))) tabs.push([c.id, x]);
        }
      }
      if (todo.length) { const [id, x] = todo[0], r = await PP_VIDEO.lookAcct(id, x.k); if (r.a) await csAcctShow(id + '|' + x.k); await new Promise(q => setTimeout(q, 300)); continue; }
      if (!tabs.length || (await api.storage.local.get('ppAcctRead')).ppAcctRead === false || !(await FC.quietOK()).ok) break;
      const L = await siteLimits(), siteOf = x => rpSite({ site: x.site, acct: PP_VIDEO.acctOf(x) }), q = tabs.find(([, x]) => !siteWait(L, siteOf(x))); if (!q) break;
      if (!INFO_BUSY.size) { const a = await csTabLook(q[0], q[1].k); await siteNote(siteOf(q[1]), !!a); await csAcctShow(q[0] + '|' + q[1].k); }
      await new Promise(r => setTimeout(r, INFO_GAP()));
    }
  } catch (e) { console.warn('PageProof who posted it:', e); } finally { CS_AC.on = false; }
}

// ---------------------------------------------------------------- a whole network was approved by mistake
// Before 4.190 Approve could cover all of youtube.com. That no longer counts; what it marked Licensed can go back.
let CS_WHOLE = null;
async function csWholeRead() {
  await RS_LISTS.load();
  const since = (await FC.meta.get('wholeSocialOk')) || 0, whole = s => RS_LISTS.wholeSocial(s), lists = RS_LISTS.allowed.filter(whole), all = new Set(lists), O = { sites: new Set(), copies: [], pages: [], lists, clients: [], vids: [] };
  const C = new Map((await FC.DB.all('clients')).map(c => [c.name, c]));
  for (const c of C.values()) { const l = (c.licensed || []).filter(whole); if (l.length) O.clients.push([c.name, l]); }
  for (const c of await FC.DB.by('copies', 'status', 'licensed')) if (/^Approved site/.test(c.auto || '') && PP_SOCIAL.isSocial(c.site) && !(Date.parse(c.answered) <= since) && !FC.acctApproved(c.acct, C.get(c.client))) { O.copies.push(c.id); O.sites.add(FC.baseOf(c.site)); }
  const page = (id, l, own, okd) => {
    const soc = l.filter(x => x.st === 'licensed' && PP_SOCIAL.isSocial(x.site) && (x.ansAt || 0) > since && !okd(x));
    // Marked together in one press: the list says so, or several of that network at the same moment.
    const hit = soc.filter(x => { const b = FC.baseOf(x.site); return all.has(b) || own.includes(b) || soc.some(y => y !== x && FC.baseOf(y.site) === b && Math.abs((y.ansAt || 0) - (x.ansAt || 0)) < 1500); });
    if (hit.length) { O.pages.push([id, hit.map(x => x.k)]); for (const x of hit) O.sites.add(FC.baseOf(x.site)); }
  };
  for (const c of await PP_VIDEO.clients()) {
    const own = [...(c.ok || []), ...((C.get(c.name) || {}).licensed || [])].filter(whole); if ((c.ok || []).some(whole)) O.vids.push([c.id, c.ok.filter(whole)]);
    const okd = await PP_VIDEO.approvals(c); page(c.id, Object.values((await PP_VIDEO.results(c.id)).items), own, x => okd(x.site, x.url, x));
  }
  const np = await PP_WATCH.noPhoto(); for (const n of new Set(np.map(x => x.client))) page('p:' + n, np.filter(x => x.client === n), ((C.get(n) || {}).licensed || []).filter(whole), x => !!FC.acctApproved(PP_VIDEO.acctOf(x), C.get(n)));
  return O;
}
async function csWholeBar() {
  try { if (!CS_WHOLE) CS_WHOLE = await csWholeRead(); } catch (e) { console.warn('PageProof approved networks:', e); return ''; }
  const O = CS_WHOLE, n = O.copies.length, m = O.pages.reduce((a, [, l]) => a + l.length, 0); if (!n && !m) return '';
  const what = [n ? plural(n, 'copy', 'copies') + ' in All copies' : '', m ? plural(m, 'page') + ' in Credit search' : ''].filter(Boolean).join(' and ');
  return `<div class="banner warn" id="csWhole" role="status"><div style="flex:1 1 300px;min-width:0"><b>All of ${esc([...O.sites].join(', '))} was approved, not one account</b><div>${what} ${n + m === 1 ? 'was' : 'were'} marked Licensed by that. Approve now only works on one account. Put ${n + m === 1 ? 'it' : 'them'} back to look at ${n + m === 1 ? 'it' : 'them'} yourself?</div></div><button class="btn primary sm" data-act="cswhole">Put ${n + m === 1 ? 'it' : 'all ' + (n + m)} back to review</button><button class="btn sm" data-act="cswholeok">Keep Licensed</button></div>`;
}
async function csWholeLists(O, on) {      // the network's name leaves the approved lists, or goes back
  if (O.lists.length) { await RS_LISTS.load(); RS_LISTS.allowed = on ? [...new Set([...RS_LISTS.allowed, ...O.lists])] : RS_LISTS.allowed.filter(s => !O.lists.includes(s)); await RS_LISTS.save(); }
  for (const [n, l] of O.clients) for (const s of l) await FC.licenseSite(n, s, on);
  for (const [id, l] of O.vids) await PP_VIDEO.edit(id, c => { c.ok = (c.ok || []).filter(s => !l.includes(s)); if (on) c.ok.push(...l); });
}
Object.assign(ACTS, {
  cssoc: v => { VS.soc = v; VS.sel = VS.hold = ''; VS.kind = 'all'; VS.ac = VS.fp = VS.rp = ''; VS.max = 60; render(true); },
  csacfind: async v => {
    if (CS_AC.busy) return; const [c, x] = await vsItem(v); if (!x) return;
    CS_AC.busy = v; await render(true); let a = null;
    try { const r = await PP_VIDEO.lookAcct(c.id, x.k); a = r.a || await csTabLook(c.id, x.k); } catch (e) { console.warn('PageProof who posted it:', e); } finally { CS_AC.busy = ''; }
    if (!a) { VS.ac = v; toast('The post does not say who posted it. Open it and put the account in.'); } else toast('Posted by ' + a.handle + '.');
    if (state.shown === 'video') render(true);
  },
  csacset: async v => { closeRowMenu(); VS.fp = VS.rp = ''; VS.ac = VS.ac === v ? '' : v; await render(true); const i = document.getElementById('csAcIn'); if (i) { i.focus(); i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ACTS.csacput(v); } }); } },
  csacput: async v => {
    const i = document.getElementById('csAcIn'), t = i ? i.value.trim() : '', [c, x] = await vsItem(v); if (!x) return; if (!t) { if (i) i.focus(); return; }
    const a = PP_SOCIAL.fromTyped(t, x.site); if (!a || PP_SOCIAL.listed(a.plat) !== PP_SOCIAL.listed(PP_SOCIAL.platform(x.site).site)) { toast('That is not an account on ' + csNet(x) + '. Type the @handle or paste the profile link.'); i.focus(); return; }
    const was = await PP_VIDEO.saveAcct(c.id, x.k, a, { hand: 1 }); VS.ac = ''; toast('Posted by ' + a.handle + '.', async () => { await PP_VIDEO.saveAcct(c.id, x.k, was || undefined); render(true); }); render(true);
  },
  cswholeok: async () => { await FC.meta.set('wholeSocialOk', Date.now()); CS_WHOLE = null; render(true); },
  cswhole: async (v, el) => {
    el.disabled = true; const O = await csWholeRead(), undo = []; await csWholeLists(O, false);
    if (O.copies.length) undo.push(await FC.answer(O.copies, 'new', { auto: '' }));
    for (const [id, ks] of O.pages) undo.push(await vsAnswer(id, ks, 'new'));
    const n = O.copies.length + O.pages.reduce((a, [, l]) => a + l.length, 0); CS_WHOLE = null; if (typeof dropFC === 'function') dropFC();
    try { PP_STATS.add('credit.wholeback', n); } catch (e) { /* no stats */ }
    toast(plural(n, 'result') + ' back in To review.', async () => { for (const u of undo.reverse()) if (u) await u(); await csWholeLists(O, true); CS_WHOLE = null; if (typeof dropFC === 'function') dropFC(); render(true); }); render(true);
  },
});
