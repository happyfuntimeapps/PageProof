// Tools › Search fewer photos: app.html#bigtest (Ben's picks 1-10, 2026-12-21). The numbers come from
// pp-fewer-core.js, the rule itself from fc-store.js. The page answers one question in one sentence,
// from searches already done: is it enough to search the first few photos of each shoot first?
//  1 the answer from past searches  2 one sentence, then Careful / Balanced / Fast  3 a plain answer per
//  client  4 Test this client  5 its answer while it runs, stops by itself  6 turn it on for real
//  7 checks itself (1 in 10 parked shoots)  8 the copies that would have waited  9 weeks left
//  10 the old Big shoots test folded away under More tests and settings
const FW = { scan: null, busy: false, asked: 0, err: '', more: false, all: false, miss: 8, parked: false, prep: null, stop: false, live: { n: -1, at: 0 }, plan: null, q: '' };
const FW_NAME = { 8: ['Careful', 'Search 8 photos of each shoot first'], 5: ['Balanced', 'Search 5 photos of each shoot first'], 3: ['Fast', 'Search 3 photos of each shoot first'] };
const fwN = n => Math.round(n).toLocaleString();
const fwP = x => PP_FEWER.pct(x) + '%';

// The saved numbers at once; new ones are worked out behind the page when they are over 10 minutes old.
async function fwScan(force) {
  if (!FW.scan) FW.scan = await PP_FEWER.last();
  if (!FW.busy && (force || !FW.scan || Date.now() - FW.scan.at > 600000) && Date.now() - FW.asked > (force ? 0 : 60000)) {
    FW.busy = true; FW.asked = Date.now(); FW.err = '';
    PP_FEWER.scan().then(v => { FW.scan = v; }).catch(e => { FW.err = String(e && e.message || e); console.warn('PageProof search fewer photos:', e); })
      .finally(() => { FW.busy = false; if (state.shown === 'bigtest' && !BT.open && !document.querySelector('#fwMore :is(input, select):focus, #fwFind:focus')) render(true); });
  }
  return FW.scan;
}
function fwSure(num, small) {
  const n = PP_FEWER.sureOf(num), t = ["Can't tell yet", 'Not sure yet', 'Fairly sure', 'Very sure'][n];
  return `<div class="fwsure" role="img" aria-label="How sure is this: ${t}"><b>How sure is this?</b>${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}<span>${t}.${small || ''}</span></div>`;
}
const fwBar = (l, v, c) => `<div class="fwbar"><span>${l}<b class="num">${fwP(v)}</b></span><u><i style="--w:${PP_FEWER.pct(v)}%;--c:${c}"></i></u></div>`;

// 1 + 2: the answer, then how careful to be.
function fwAnswer(v, k) {
  const n = v.all[k];
  if (n.pages < 15 || n.shoots < 3) return `<section class="card fwans" id="fwAnswer"><h2>Not enough searched shoots to answer this yet.</h2><p>PageProof needs a few shoots with 10 or more searched photos and at least 15 copies between them. So far there ${n.shoots === 1 ? 'is 1 shoot' : 'are ' + fwN(n.shoots) + ' shoots'} with ${plural(n.pages, 'copy', 'copies')}. Test a client below: that takes about 2 hours and gives an answer for that client.</p></section>`;
  const x = n.per2 > 0 ? n.per1 / n.per2 : 0, times = x >= 1.5 ? (x >= 3 ? Math.round(x) : Math.round(x * 10) / 10) : 0;
  return `<section class="card fwans" id="fwAnswer"><h2>Search ${k} photos of each shoot first. ${!n.per2 ? 'The photos left over found no copies at all.' : times ? `The photos left over find ${times} times fewer copies.` : 'But the photos left over find almost as many copies, so this saves little.'}</h2>
    <p>If one of the ${k} has a copy, PageProof searches the rest of that shoot. If none do, the rest is parked: it is searched after everything else. You do ${fwP(n.s)} of the searches now and get ${fwP(n.f)} of the copies.</p>
    ${fwSure(n, ` Based on ${fwN(n.all)} photos from ${plural(n.shoots, 'shoot')} you already searched, with ${plural(n.pages, 'page')} that used them.${v.out ? ` One shoot with ${fwN(v.out.pages)} pages is left out, because it would have made the answer look better than it is.` : ''}`)}
    <span class="kfaint">Where only part of a shoot was searched, PageProof works out the answer for the whole shoot. Keep searching already hurries shoots where a copy turned up, so past searches can still look a little too good. Test this client and the 1 in 10 check do not have that problem.</span></section>`;
}
function fwOpts(v, k) {
  return `<section class="card fwcard" id="fwOpts"><div class="fwh">How careful should it be?</div><div class="fwopts" role="radiogroup" aria-label="How careful">${FC.FEW.ks.map(x => { const n = v.all[x], [nm, d] = FW_NAME[x]; return `<label class="fwopt${x === k ? ' on' : ''}"><span class="t"><input type="radio" name="fwK" value="${x}" data-act="fwk" data-v="${x}" ${x === k ? 'checked' : ''}>${nm}${x === 5 ? '<span class="tag ok">Suggested</span>' : ''}</span><span class="d">${d}</span>${n.pages ? fwBar('Searches to do now', n.s, KC.blue) + fwBar('Copies found now', n.f, KC.green) + `<span class="d">Likely between ${fwP(n.lo)} and ${fwP(n.hi)}</span>` : ''}</label>`; }).join('')}</div></section>`;
}
// 9: weeks left for the library
function fwTime(v, k) {
  const p = v.pass, w = n => { const x = n / p.week; return x < 1.5 ? 'About a week' : fwN(x) + ' weeks'; };
  if (!p.never) return '';
  return `<section class="card fwcard" id="fwTime"><div class="fwh">Time to search every photo once</div><div class="fwkt"><div><b class="num">${fwN(p.never)}</b><span>photos never searched</span></div>
    ${p.week >= 20 ? `<div><b class="num">${w(p.never)}</b><span>searching every photo, at last week's speed (${fwN(p.week)} photos)</span></div><div><b class="num ok">${w(p[k])}</b><span>for the first pass, with ${k} photos first for every client</span></div>`
    : `<div><b class="num ok">${fwN(p[k])}</b><span>searches in the first pass, with ${k} photos first for every client</span></div>`}</div>
    <p class="kfaint">The first pass leaves about ${fwN(p.never - p[k])} parked photos. They are searched after it.</p></section>`;
}
// 3: one plain answer per client
const FW_V = { good: ['Works well', KC.green], careful: ['Misses too much, use Careful', KC.amber], no: ['Misses too much, search everything', KC.red], little: ['Little to save', KC.grey], few: ["Can't tell yet", KC.blue], small: ['Only small shoots', KC.grey] };
function fwVerdict(r, k) { return r.photos && !r.big ? 'small' : PP_FEWER.verdict(r.by, k); }
function fwClients(v, k, tests, few) {
  const rank = { good: 0, careful: 1, few: 2, no: 3, little: 4, small: 5 };
  const rows = v.rows.map(r => ({ ...r, on: few.on[r.name] ? few.on[r.name].k : 0 })).map(r => ({ ...r, vd: fwVerdict(r, r.on || k), t: tests[r.name] })).filter(r => r.photos && (r.big || r.searching || r.by[k].all || r.on))
    .sort((a, b) => !!b.on - !!a.on || b.searching - a.searching || rank[a.vd] - rank[b.vd] || b.bigNever - a.bigNever);
  if (!rows.length) return '';
  const good = rows.filter(r => r.vd === 'good' && !r.on && r.searching), q = FW.q.trim().toLowerCase(), shown = (r, i) => (q ? r.name.toLowerCase().includes(q) : FW.all || i < 12);
  const btn = r => {
    if (FW.prep && FW.prep.client === r.name || r.t && r.t.state !== 'done') return `<a class="btn kbtn" href="#bigtest?test=${encodeURIComponent(r.name)}">See the test</a>`;
    const seen = r.t ? `<a class="klink" href="#bigtest?test=${encodeURIComponent(r.name)}">Last test</a>` : r.big && r.vd !== 'few' ? `<a class="klink" href="#bigtest?test=${encodeURIComponent(r.name)}">Test</a>` : '';
    if (r.on) return `${seen}<button class="btn kbtn" data-act="fwoff" data-v="${esc(r.name)}">Turn off</button>`;
    if (r.vd === 'good') return `${seen}<button class="btn kbtn" data-act="fwon" data-v="${k}:${esc(r.name)}">Turn on</button>`;
    if (r.vd === 'careful') return `${seen}<button class="btn kbtn" data-act="fwon" data-v="8:${esc(r.name)}">Turn on Careful</button>`;
    if (r.vd === 'few') return `${seen}<a class="btn kbtn" href="#bigtest?test=${encodeURIComponent(r.name)}">Test this client</a>`;
    return seen + '<span class="kfaint">Search everything</span>';
  };
  return `<section class="card fwcard" id="fwClients"><div class="fwln"><div class="fwh">Your clients</div><span class="sp"></span>${rows.length > 12 ? `<label class="ksearch">${KI.search}<input id="fwFind" type="search" placeholder="Find a client" aria-label="Find a client" value="${esc(FW.q)}"></label>` : ''}${good.length ? `<button class="btn kbtn" data-act="fwongood" data-v="${k}" id="fwOnGood">Turn on where it works well (${good.length})</button>` : ''}</div>
    <div class="fwscroll"><table class="fwtab"><thead><tr><th>Client</th><th>Is ${k} photos first right for them?</th><th class="r">Photos checked</th><th class="r">Copies</th><th class="r">Searches now</th><th class="r">Copies now</th><th></th></tr></thead><tbody>${rows.map((r, i) => { const n = r.by[r.on || k], has = n.all > 0; return `<tr data-client="${esc(r.name)}" ${shown(r, i) ? '' : 'hidden'}><td><b>${esc(r.name)}</b>${r.searching ? '' : '<span class="kfaint">Not being searched</span>'}</td><td><span class="fwvd" style="--c:${FW_V[r.vd][1]}">${FW_V[r.vd][0]}</span>${r.on ? `<span class="tag ok">On · ${FW_NAME[r.on][0]}</span>` : ''}</td><td class="r num">${fwN(n.all)}</td><td class="r num">${fwN(n.pages)}</td><td class="r num">${has ? fwP(n.s) : '–'}</td><td class="r num">${n.pages ? fwP(n.f) : '–'}</td><td class="r"><span class="fwbtns">${btn(r)}</span></td></tr>`; }).join('')}</tbody></table></div>
    ${rows.length > 12 && !FW.all ? `<button class="klink" data-act="fwall">Show all ${rows.length} clients</button>` : ''}<p class="kfaint">Photos checked: the ones already searched, in shoots with 10 or more of them. Copies: pages answered Stolen or Licensed, or lining up 85% or more.</p></section>`;
}
// 6 + 7: what it does now, and is it still right
function fwOn(v, few) {
  const on = Object.entries(few.on); if (!on.length) return '';
  const n = v.now, since = on.map(([, o]) => o.at).sort()[0];
  return `<section class="card fwans" id="fwOn"><div class="fwln"><span class="tag ok">On for ${plural(on.length, 'client')}</span><span class="kfaint">Since ${esc(new Date(since).toLocaleDateString([], { month: 'long', day: 'numeric' }))}</span><span class="sp"></span><button class="btn kbtn" data-act="fwoffall">Turn off for everyone</button></div>
    <div class="fwkt"><div><b class="num">${fwN(n.parked)}</b><span>photos parked, searched last</span></div><div><b class="num">${fwN(n.shoots)}</b><span>shoots parked, no copy in their first photos</span></div><div><b class="num">${fwN(n.hit)}</b><span>shoots with a copy, searched in full</span></div><div><b class="num">${fwN(n.first)}</b><span>shoots still on their first photos</span></div></div>
    <p>Parked photos are never dropped. A new copy opens its whole shoot by itself, and you can open any shoot here.</p>
    ${n.list.length ? `<div><button class="klink" data-act="fwparked" aria-expanded="${FW.parked}">${FW.parked ? 'Hide the parked shoots' : 'See the parked shoots'}</button></div>${FW.parked ? `<div class="fwscroll fwlong"><table class="fwtab" id="fwParked"><tbody>${n.list.map(s => `<tr><td><b>${esc(s.name)}</b></td><td class="kfaint">${esc(s.client)}</td><td class="r num">${plural(s.n, 'photo')} parked</td><td class="r"><button class="btn kbtn" data-act="fwopen" data-v="${esc(s.id)}">Search this shoot in full</button></td></tr>`).join('')}</tbody></table></div>` : ''}` : ''}</section>`;
}
function fwChecks(v, few) {
  if (!Object.keys(few.on).length) return '';
  const cl = new Map(); for (const w of v.weeks) { const c = cl.get(w.client) || { client: w.client, checked: 0, missed: 0, found: 0 }; c.checked += w.checked; c.missed += w.missed; c.found += w.found; cl.set(w.client, c); }
  const rows = [...cl.values()].filter(c => c.checked), say = c => { const s = PP_FEWER.still(c); if (c.checked < 3) return ['Too few checked to say', KC.blue]; if (s == null || s >= 0.8 || c.missed < 2) return ['Fine', KC.green]; const k = (few.on[c.client] || {}).k; return [k && k < 8 ? 'Too low, use Careful' : 'Too low, turn it off', KC.amber]; };
  return `<section class="card fwcard" id="fwChecks"><div class="fwh">Is it still right?</div><p class="kfaint">1 in 10 parked shoots is searched in full anyway, just to check. There are no test batches to run.</p>
    ${rows.length ? `<table class="fwtab"><thead><tr><th>Client</th><th class="r">Parked shoots checked</th><th class="r">Copies missed</th><th class="r">Copies still found</th><th></th></tr></thead><tbody>${rows.map(c => { const s = PP_FEWER.still(c), [t, col] = say(c), k = (few.on[c.client] || {}).k; return `<tr><td><b>${esc(c.client)}</b></td><td class="r num">${c.checked}</td><td class="r num">${c.missed}</td><td class="r num">${s == null ? '–' : 'about ' + fwP(s)}</td><td><span class="fwvd" style="--c:${col}">${t}</span>${/^Too low/.test(t) ? `<button class="btn kbtn" data-act="${k < 8 ? 'fwon' : 'fwoff'}" data-v="${k < 8 ? '8:' : ''}${esc(c.client)}">${k < 8 ? 'Use Careful' : 'Turn off'}</button>` : ''}</td></tr>`; }).join('')}</tbody></table>` : '<p>No parked shoot has been checked yet. The first ones show here after a few days of searching.</p>'}</section>`;
}
// 8: the copies that would have had to wait
async function fwMiss(v, k, few) {
  const w = v.wait[k]; if (!w || !w.list.length) return '';
  const list = w.list.slice(0, FW.miss), cs = new Map((await FC.DB.getMany('copies', list.map(c => c.id))).filter(Boolean).map(c => [c.id, c])), ps = new Map((await FC.DB.getMany('photos', list.map(c => c.photo))).filter(Boolean).map(p => [p.id, p]));
  const safe = t => (/^(data:image\/|blob:|https:\/\/)/.test(t || '') ? esc(t) : '');
  const pic = async (r, alt) => { const t = safe(await FC.thumbOf(r).catch(() => '')) || (r && safe(r.img)); return t ? `<img src="${t}" alt="${alt}" loading="lazy">` : '<i></i>'; };
  const worth = c => (few.worth[c.id] != null ? few.worth[c.id] : c.st === 'stolen' ? 1 : c.st === 'licensed' ? 0 : null);
  const card = async c => { const a = worth(c), url = /^https?:\/\//.test(c.url || '') ? esc(c.url) : ''; return `<div class="fwmc${a == null ? '' : ' done'}" data-id="${esc(c.id)}"><div class="pp">${await pic(ps.get(c.photo), 'Your photo')}${await pic(cs.get(c.id), 'Their copy')}</div><div class="in"><b>${url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${esc(c.site)}</a>` : esc(c.site)}</b><span class="kfaint">${esc(c.shoot)}</span>
    ${c.st === 'stolen' || c.st === 'licensed' ? `<span><span class="tag ${c.st === 'stolen' ? 'bad' : 'ok'}">${c.st === 'stolen' ? 'You said Stolen' : 'You said Licensed'}</span></span>` : a == null ? `<span class="fwbtns"><button class="btn kbtn" data-act="fwworth" data-v="1:${esc(c.id)}">Worth it</button><button class="btn kbtn" data-act="fwworth" data-v="0:${esc(c.id)}">Not worth it</button></span>` : `<span class="fwbtns"><span class="tag ${a ? 'ok' : 'grey'}">${a ? 'Worth it' : 'Not worth it'}</span><button class="klink" data-act="fwworth" data-v="x:${esc(c.id)}">Change</button></span>`}</div></div>`; };
  const said = w.list.map(worth).filter(a => a != null), yes = said.filter(Boolean).length;
  return `<section class="card fwcard" id="fwMiss"><div class="fwln"><div class="fwh">Copies that would have had to wait: about ${fwN(w.n)}</div><span class="sp"></span><span class="kfaint">Your photo on the left, theirs on the right</span></div>
    <p class="kfaint">With ${k} photos first, these would be found later, when their parked shoot gets its turn. Tell PageProof which ones are worth your time. This changes nothing in Copies found.</p>
    <div class="fwms">${(await Promise.all(list.map(card))).join('')}</div>
    ${w.list.length > list.length ? `<div><button class="klink" data-act="fwmore">Show more</button></div>` : ''}
    <p class="fwh" id="fwWorth">${said.length < 5 ? 'Answer at least 5 to see how many of the waiting copies matter.' : `${yes} of the ${said.length} you answered are worth it, so about ${fwN(w.n * yes / said.length)} of the ${fwN(w.n)} waiting copies matter.`}</p></section>`;
}
// The whole page. old = the Big shoots test page, folded away (10).
async function fwPage(old, open) {
  const v = await fwScan(), few = await FC.fewer(), k = few.k;
  const more = `<details class="card fwcard" id="fwMore" ${open || FW.more ? 'open' : ''}><summary><b>More tests and settings</b><span class="kfaint">Big shoots test on a folder picked by hand, whole library estimate, old tests</span></summary><div class="fwold">${old}</div></details>`;
  if (!v) return `<div class="rvn kpn btpage fwpage"><section class="card fwans" id="fwWait"><h2>${FW.err ? 'The numbers could not be worked out.' : 'Working out the answer from your past searches…'}</h2><p>${FW.err ? esc(FW.err) : 'Nothing is searched for this. It takes a few seconds, longer in a big library.'}</p>${FW.err ? '<div><button class="btn kbtn" data-act="fwagain">Try again</button></div>' : ''}</section>${more}</div>`;
  const tests = await PP_FEWER.tests(), st = fwOn(v, few);
  return `<div class="rvn kpn btpage fwpage">${st}${fwAnswer(v, k)}<div class="fw2"><div class="fwcol">${fwOpts(v, k)}${fwTime(v, k)}${fwChecks(v, few)}</div>${fwClients(v, k, tests, few)}</div>${await fwMiss(v, k, few)}
    <p class="kfaint" id="fwAt">${FW.busy ? 'Working out new numbers…' : 'Worked out ' + esc(new Date(v.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '.'} <button class="klink" data-act="fwagain" ${FW.busy ? 'disabled' : ''}>Work it out again</button></p>${more}</div>`;
}

// 4 + 5: the test of one client
async function fwTestPage(client) {
  const back = `<div class="btback"><a class="klink" href="#bigtest">‹ Search fewer photos</a></div>`, err = FW.err ? `<div class="kbar warn slim" id="fwErr"><div><b>${esc(FW.err)}</b></div></div>` : '';
  const wrap = h => `<div class="rvn kpn btpage fwpage">${back}${err}${h}</div>`;
  const t = await PP_FEWER.test(client);
  if (!t) {
    if (!FW.plan || FW.plan.client !== client) FW.plan = await PP_FEWER.plan(client);
    const p = FW.plan, nm = esc(client);
    if (!p) return wrap(`<section class="card fwans"><h2>This client was not found.</h2></section>`);
    if (!p.todo) return wrap(`<section class="card fwans" id="fwStart"><h2>Nothing to test for ${nm}</h2><p>${p.big ? 'Every photo in the big shoots of this client was searched already.' : 'This client has no shoots with 10 or more photos, so every photo is searched as usual.'}</p></section>`);
    return wrap(`<section class="card fwans" id="fwStart"><h2>Test ${nm}</h2><p>PageProof picked ${plural(p.shoots.length, 'shoot')}${p.shoots.length > 2 ? ', big ones more often than small ones' : ''}, takes up to 15 photos by chance from each, and searches them all. There is no folder to pick and nothing to set.</p>
      <div class="fwkt"><div><b class="num">${fwN(p.todo)}</b><span>photos to search at most</span></div><div><b>About ${btMin(p.ms)}</b><span>${btEta(p.ms, await btHours())}</span></div><div><b>Nothing wasted</b><span>every copy goes to Copies found</span></div></div>
      <ul class="btul">${p.shoots.map(s => `<li>${esc(s.name)} · ${fwN(s.ids.length)} of ${plural(s.size, 'photo')}</li>`).join('')}</ul>
      <div class="fwln"><button class="btn kbtn primary" data-act="fwgo" data-v="${nm}" id="fwGo">Start the test</button><a class="btn kbtn" href="#bigtest">Cancel</a><span class="kfaint">Keep searching waits until the test is done.</span></div></section>`);
  }
  const c = await PP_FEWER.testCheck(client), r = c.r, d = c.t, prep = FW.prep && FW.prep.client === client ? FW.prep : null, done = d.state === 'done', rate = (await FC.meta.get('bigTestRate').catch(() => 0)) || BT_RATE;
  const stuck = d.state === 'preparing' && !prep;
  const line = done ? `<span class="tag ok">Done</span><span class="kfaint">${esc(client)} · ${fwN(r.n)} of ${fwN(r.of)} photos searched${d.why === 'clear' ? '. It stopped by itself, because more searching would not change the answer' : d.why === 'stopped' ? '. You stopped it' : ''}</span>`
    : `<span class="${stuck ? 'tag warn' : 'ktag acc'}">${stuck ? 'Stopped' : 'Testing now'}</span><span class="kfaint">${esc(client)} · ${fwN(r.n)} of ${fwN(r.of)} photos${stuck ? '' : ' · about ' + btMin((r.of - r.n) * rate) + ' left'}</span>`;
  const vd = PP_FEWER.verdict(Object.fromEntries(await Promise.all(FC.FEW.ks.map(async k => [k, k === r.k ? r.num : (await PP_FEWER.testState(d, k)).num]))), r.k), few = await FC.fewer(), on = few.on[client];
  const act = !done ? '' : on ? `<span class="tag ok">On · ${FW_NAME[on.k][0]}</span>` : vd === 'good' ? `<button class="btn kbtn${r.sure < 2 ? '' : ' primary'}" data-act="fwon" data-v="${r.k}:${esc(client)}">Turn it on for this client</button>` : vd === 'careful' ? `<button class="btn kbtn${r.sure < 2 ? '' : ' primary'}" data-act="fwon" data-v="8:${esc(client)}">Turn on Careful for this client</button>` : '';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  return wrap(`<section class="card fwans" id="fwRun"><div class="fwln">${line}<span class="sp"></span>${done ? '' : stuck ? `<button class="btn kbtn primary" data-act="fwgo" data-v="${esc(client)}">Carry on</button><button class="btn kbtn" data-act="fwstop" data-v="${esc(client)}">Stop, keep the answer so far</button>` : `<button class="btn kbtn" data-act="fwstop" data-v="${esc(client)}">Stop, keep the answer so far</button>`}</div>
    <h2 id="fwLine">${esc(cap(PP_FEWER.testLine(r, done)))}</h2>${done ? '' : `<div class="kbarline"><i style="width:${btPct(r.n, r.of)}%"></i></div>`}
    ${fwSure(r.num, done ? (vd === 'few' ? ' Too few copies turned up to give a clear answer.' : '') + (r.sure < 2 ? ' Add 10 more shoots to be surer. What was searched already still counts.' : '') : ' PageProof stops by itself once more searching would not change the answer.')}
    ${prep ? `<p class="kfaint" id="fwPrep">Getting the photos ready from Google Drive: ${prep.n} of ${prep.of}. Keep PageProof open until this is done. The searching runs in the background.</p>` : ''}
    ${done && vd !== 'few' ? `<p><span class="fwvd" style="--c:${FW_V[vd][1]}">${FW_V[vd][0]}</span></p>` : ''}${done ? `<div class="fwln">${act}<button class="btn kbtn${r.sure < 2 ? ' primary' : ''}" data-act="fwadd" data-v="${esc(client)}">Add 10 more shoots</button>${r.num.pages ? `<a class="btn kbtn" id="fwSee" href="#found?client=${encodeURIComponent(client)}">See this client's copies</a>` : ''}<button class="klink" data-act="fwnew" data-v="${esc(client)}">Start over with other shoots</button></div>` : ''}<p class="kfaint">From ${plural(r.num.pages, 'copy', 'copies')} in ${plural(r.num.all, 'searched photo')}.${done && r.num.pages ? ' Answer the new copies, and the ones you remove stop counting here.' : ''}</p></section>
    <section class="card fwcard" id="fwShoots"><div class="fwln"><div class="fwh">The ${plural(r.shoots.length, 'shoot')} PageProof picked</div><span class="sp"></span><div class="fwkey"><span><i class="f"></i>First ${r.k}</span><span><i class="n"></i>The rest, searched to check</span><span><i class="c"></i>Found a copy</span><span><i></i>Not searched yet</span></div></div>
      ${r.shoots.map(s => `<div class="fwsht"><div><b>${esc(s.name)}</b><span class="kfaint">Shoot of ${plural(s.size, 'photo')}</span></div><span class="fwdots">${s.cells.map(x => `<i class="${x.copy ? 'c' : !x.done ? '' : x.first ? 'f' : 'n'}" title="${x.copy ? 'Found a copy' : !x.done ? 'Not searched yet' : 'Searched, no copy'}"></i>`).join('')}</span><span class="kfaint">${!s.n ? 'Next' : !s.fin ? s.n + ' of ' + s.cells.length + ' searched' : s.hit ? 'Would be searched in full' : s.pages ? 'Parked, ' + plural(s.pages, 'copy', 'copies') + ' would wait' : 'Parked, nothing missed'}</span></div>`).join('')}</section>`);
}
async function fwRun(t) {
  const of = t.shoots.filter((s, i) => !(t.ready || []).includes(i)).reduce((a, s) => a + s.ids.length, 0);
  FW.prep = { client: t.client, n: 0, of }; FW.stop = false; FW.err = ''; render(true);
  try {
    await PP_FEWER.run(t, () => { FW.prep.n++; const el = document.getElementById('fwPrep'); if (el) el.firstChild.nodeValue = `Getting the photos ready from Google Drive: ${FW.prep.n} of ${FW.prep.of}. Keep PageProof open until this is done. The searching runs in the background.`; }, () => FW.stop);
  } catch (e) { FW.err = String(e && e.message || e); }
  const stopped = FW.stop; FW.prep = null; FW.stop = false;
  if (stopped) { t.why = 'stopped'; await PP_FEWER.stopTest(t); }
  FW.scan = await PP_FEWER.last(); if (state.shown === 'bigtest') render(true);
}
async function fwSet(names, k, msg) {
  const was = (await FC.fewer()).on; await FC.setFewer(names, k); FW.asked = 0; fwScan(true); toast(msg, async () => { const f = await FC.fewer(); for (const n of [].concat(names)) { if (was[n]) f.on[n] = was[n]; else delete f.on[n]; } await FC.setFewerPart({ on: f.on }); fwScan(true); render(true); }); render(true);
}
Object.assign(ACTS, {
  fwk: async v => { await FC.setFewerPart({ k: +v }); FW.miss = 8; render(true); },
  fwon: async v => { const [k, ...n] = String(v).split(':'), name = n.join(':'); await fwSet([name], +k, `${FW_NAME[+k][0]} is on for ${name}. Its shoots now get ${k} photos first.`); },
  fwoff: async v => fwSet([v], 0, `Off for ${v}. Every photo is searched as before.`),
  fwoffall: async () => fwSet(Object.keys((await FC.fewer()).on), 0, 'Off for everyone. Every photo is searched as before.'),
  fwongood: async v => { const f = await FC.fewer(), l = FW.scan.rows.filter(r => r.searching && !f.on[r.name] && fwVerdict(r, +v) === 'good').map(r => r.name); await fwSet(l, +v, `On for ${plural(l.length, 'client')}.`); },
  fwall: () => { FW.all = true; render(true); },
  fwmore: () => { FW.miss += 12; render(true); },
  fwparked: () => { FW.parked = !FW.parked; render(true); },
  fwopen: async v => { const n = await FC.fewOpen(v); if (FW.scan) FW.scan.now.list = FW.scan.now.list.filter(s => s.id !== v); toast(`${plural(n, 'photo')} go to the front of the line.`); render(true); },
  fwagain: () => { FW.asked = 0; fwScan(true); render(true); },
  fwworth: async v => { const [a, ...i] = String(v).split(':'), id = i.join(':'), f = await FC.fewer(); if (a === 'x') delete f.worth[id]; else f.worth[id] = +a; await FC.setFewerPart({ worth: f.worth }); render(true); },
  fwgo: async v => {
    if (FW.prep) return toast('Another test is getting its photos ready. Start this one when it is done.');
    const st = await FC.driveState(true);
    if (st !== 'granted') return toast(st === 'offline' ? 'Can\'t reach Google Drive.' : 'Press Allow (the yellow bar at the top), then Start the test again.');
    let t = await PP_FEWER.test(v);
    if (!t) { const p = FW.plan && FW.plan.client === v ? FW.plan : await PP_FEWER.plan(v); t = { v: 2, client: v, created: new Date().toISOString(), shoots: p.shoots, jobs: [], ready: [], state: 'preparing' }; await PP_FEWER.putTest(t); FW.plan = null; }
    fwRun(t);
  },
  fwadd: async v => {
    if (FW.prep) return toast('Another test is getting its photos ready. Add shoots when it is done.');
    const st = await FC.driveState(true);
    if (st !== 'granted') return toast(st === 'offline' ? 'Can\'t reach Google Drive.' : 'Press Allow (the yellow bar at the top), then press Add 10 more shoots again.');
    const t = await PP_FEWER.more(v);
    if (!t) return toast('This client has no other big shoots with photos left to search.');
    FW.live.st = ''; fwRun(t);
  },
  fwstop: async v => {
    if (FW.prep && FW.prep.client === v) { FW.stop = true; return toast('Stopping after this photo.'); }
    const t = await PP_FEWER.test(v); if (!t) return;
    t.why = 'stopped'; await PP_FEWER.stopTest(t); toast('Stopped. The answer uses what was searched so far.'); render(true);
  },
  fwnew: async v => { await PP_FEWER.dropTest(v); FW.plan = null; FW.err = ''; render(true); },
});
// A running test looks every 5 seconds how far it is, and draws again when more photos are done.
async function fwLive() {
  const c = state.shown === 'bigtest' && !document.hidden ? routeArg('test') : '';
  if (!c) return;
  const t = await PP_FEWER.test(c).catch(() => null);
  if (!t || t.state === 'done' && FW.live.st === 'done') return;
  const n = (await FC.DB.getMany('photos', t.shoots.flatMap(s => s.ids))).filter(p => p && FC.searchedOnce(p)).length, key = c + n + t.state;
  FW.live.st = t.state;
  if (key === FW.live.n) return;
  FW.live.n = key; if (state.shown === 'bigtest' && routeArg('test') === c) render(true);
}
// Find a client: hides the other rows at once, without drawing the page again.
document.addEventListener('input', e => {
  if (!e.target || e.target.id !== 'fwFind') return;
  FW.q = e.target.value; const q = FW.q.trim().toLowerCase();
  document.querySelectorAll('#fwClients tr[data-client]').forEach((tr, i) => { tr.hidden = q ? !tr.dataset.client.toLowerCase().includes(q) : !FW.all && i >= 12; });
});
setInterval(() => { fwLive().catch(() => {}); }, 5000);
window.addEventListener('beforeunload', e => { if (FW.prep) { e.preventDefault(); e.returnValue = ''; } });
