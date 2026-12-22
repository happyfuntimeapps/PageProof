// Tools › Big shoots test: app.html#bigtest (the shared part is pp-bigtest-core.js).
// 2026-12-03 (Ben): a folder picked by hand is sorted the Smart way and searched; the report says
// what Smart caught or missed. 2026-12-04 Ben picked all 14 improvements:
//  1 Quick check (1 in 5 of the other frames)  2 the plan before any searching  3 tests in line
//  4 carry on with one click (folder remembered)  5 Test goes first  6 notice when done (runner.js)
//  7 combined report  8 cost in dollars  9 over a year  10 one-page summary print  11 look-alike sets
//  12 CSV downloads  13 why each miss was skipped  14 what-if replay with 1, 2 or 3 leads per set
// 2026-12-04 Ben's speed picks (tests took longer than his work day): 1 look-alike sets by moment
// (and the what-if replays strict, moment or loose)  3 Quick check 1 in 5 or 1 in 10  4 plan in
// work days, with overnight pauses shown  5 photos get ready while the plan is shown  6 quick pace,
// Google catches up after a rest  7 Smart's answer first, before the other side is done
const BTI = (() => {
  const s = (p, z = 16) => `<svg viewBox="0 0 16 16" width="${z}" height="${z}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  return {
    test: s('<path d="M6 1.8h4M7 1.8v4.4L3 13a1 1 0 0 0 .9 1.4h8.2A1 1 0 0 0 13 13L9 6.2V1.8"/><path d="M4.6 10.2h6.8"/>'),
    folder: s('<path d="M1.8 4.2a1 1 0 0 1 1-1h3.4l1.5 1.6h5.5a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1z"/>'),
    print: s('<path d="M4 6V2h8v4M4 11.5H2.5v-5h11v5H12"/><rect x="4" y="9.5" width="8" height="4.5"/>'),
    stop: s('<rect x="4" y="4" width="8" height="8" rx="1"/>'),
    play: s('<path d="M5 3.2v9.6L12.6 8z"/>'),
    check: s('<path d="m3 8.5 3.2 3L13 4.5"/>'),
    x: s('<path d="M4 4l8 8M12 4l-8 8"/>'),
    chev: s('<path d="m6 3.5 4.5 4.5L6 12.5"/>', 14),
    down: s('<path d="M8 2v8M4.5 6.8 8 10.3l3.5-3.5M2.5 13.5h11"/>'),
    coin: s('<circle cx="8" cy="8" r="6"/><path d="M9.8 5.8C9.4 5.2 8.8 5 8 5c-1.1 0-1.9.6-1.9 1.4 0 2 3.9 1.1 3.9 3.1 0 .9-.9 1.5-2 1.5-.9 0-1.6-.3-2-1M8 3.8V5M8 11v1.2"/>'),
    list: s('<path d="M5.5 4h8M5.5 8h8M5.5 12h8"/><circle cx="2.6" cy="4" r=".6"/><circle cx="2.6" cy="8" r=".6"/><circle cx="2.6" cy="12" r=".6"/>'),
  };
})();
const BT = { busy: '', busyId: '', n: 0, of: 0, err: '', open: '', name: '', mode: 'quick', auto: false, stopAsk: false, t0: 0, n0: 0, why: '',
  hmap: {}, line: [], pumping: false, exp: {}, what: {}, whatSets: {}, whatTune: {}, sel: new Set(), go: {} };

// ---- the page
const btMin = ms => { const m = Math.round(ms / 60000); if (m < 1) return 'under a minute'; if (m < 90) return m + ' min'; const h = ms / 3600000; return (h < 36 ? Math.round(h * 10) / 10 + ' hours' : Math.round(h / 24 * 10) / 10 + ' days'); };
const btPct = (a, b) => (b ? Math.round(a / b * 100) : 0);
const btUsd = n => '$' + (n >= 100 ? Math.round(n).toLocaleString() : n.toFixed(2));
const BT_SETS = { strict: 'Strict', moment: 'By moment', loose: 'Loose' };
const btRateTxt = r => '1 in ' + (r || BT_SAMPLE);
// 4: the PC is on during work hours only (Ben). The searches carry on by themselves when it is on again.
async function btHours() {
  const h = await FC.meta.get('bigTestHours').catch(() => null) || {};
  const from = h.from != null ? +h.from : 9, to = h.to != null ? +h.to : 18;
  return { from, to: to > from ? to : Math.min(24, from + 1), wk: h.wk != null ? !!h.wk : true };
}
// When a search of this length is done, counting only the hours the PC is on.
function btFinish(ms, H, now = Date.now()) {
  let t = new Date(now), left = ms, n = 0;
  const on = d => !H.wk || (d.getDay() > 0 && d.getDay() < 6);
  const next = d => { const x = new Date(d); x.setDate(x.getDate() + 1); x.setHours(H.from, 0, 0, 0); return x; };
  while (left > 0 && n++ < 800) {
    const s0 = new Date(t), e0 = new Date(t); s0.setHours(H.from, 0, 0, 0); e0.setHours(H.to, 0, 0, 0);
    if (!on(t) || t >= e0) { t = next(t); continue; }
    if (t < s0) t = s0;
    if (e0 - t >= left) { t = new Date(+t + left); left = 0; break; }
    left -= e0 - t; t = next(t);
  }
  return t;
}
const btHour = h => (h === 0 || h === 24 ? 'midnight' : h === 12 ? 'noon' : (h % 12) + (h < 12 ? ' AM' : ' PM'));
function btWhen(d, now = new Date()) {
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()), dd = Math.round((day(d) - day(now)) / 86400000);
  const tm = d.toLocaleTimeString([], { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined });
  return (dd <= 0 ? 'today' : dd === 1 ? 'tomorrow' : dd < 7 ? d.toLocaleDateString([], { weekday: 'long' }) : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })) + ' ' + tm;
}
// "about 7 hours of searching · done about Thursday 11 AM (2 work days)"
function btEta(ms, H) {
  const d = btFinish(ms, H), per = (H.to - H.from) * 3600000, wd = Math.ceil(ms / per);
  return 'done about ' + btWhen(d) + (ms > per * 0.9 ? ' (' + plural(wd, 'work day') + ')' : '');
}
const btHow = { lead: 'Lead frame', likely: 'Likely frame', safety: 'Safety rule (searched too)', small: 'Small shoot (all searched)', woken: 'Woken set', rest: 'Only the every-frame search' };
function btName(t, i) { return t.hide ? 'Test shoot' + (i ? ' ' + i : '') : esc(t.name || t.folder || 'Test shoot'); }
// Older tests (before 4.13x) kept "reading" until their searches were queued.
function btState(t) {
  if (t.state === 'reading' && t.sorted) return t.frames.some(f => f.job) ? 'preparing' : 'sorted';
  return t.state;
}
async function btSettings() {
  const [price, year] = await Promise.all([FC.meta.get('bigTestPrice').catch(() => null), FC.meta.get('bigTestYear').catch(() => null)]);
  return { price: price == null ? 3.5 : +price, year: +year || 0 };
}

// Why Smart searches these (Ben, 2026-12-04): each searched photo under its first reason.
function btWhyHtml(t) {
  const o = PP_BIGTEST.whyCounts(t);
  if (!o.photos) return '';
  const rows = [['Lead photo of a look-alike set', o.lead, KC.blue], ['Extra lead photo of a set', o.lead2, KC.blue],
    ...Object.entries(o.likely).sort((a, b) => b[1] - a[1]).map(([k, n]) => ['Likely: ' + k.charAt(0).toLowerCase() + k.slice(1), n, KC.teal]),
    ['Safety rule: set of 2 or 3, every photo searched', o.keep.small, KC.purple], ['Safety rule: curated shoot, nearly every photo different', o.keep.curated, KC.purple], ['Safety rule: less than 90% like its lead', o.keep.unlike, KC.purple],
    ['Small shoot (under the big shoot size): every photo searched', o.small, KC.amber], ['Other', o.other, '#9AA4B2']].filter(r => r[1]);
  const restRows = [['Rested: looks like its set\'s lead', o.rest], ['Rested: blurry or dark', o.soft], ['Rested: in a rest folder (Outtakes, Rejects…)', o.word]].filter(r => r[1]);
  const max = Math.max(1, ...rows.map(r => r[1]), ...restRows.map(r => r[1]));
  const bar = (l, n, c) => `<div class="btbar"><span>${esc(l)}</span><i style="--w:${Math.max(1, n / max * 100)}%;--c:${c}"></i><b class="num">${n.toLocaleString()}</b></div>`;
  const tags = Object.entries(o.tags).sort((a, b) => b[1] - a[1]);
  return `<section class="btsec" id="btWhy"><div class="kh3">Why Smart searches these ${o.smart.toLocaleString()} photos</div>
    ${rows.map(r => bar(r[0], r[1], r[2])).join('')}
    ${restRows.length ? `<div class="kh3 btwhyrest">Not searched by Smart: ${(o.rest + o.soft + o.word).toLocaleString()}</div>${restRows.map(r => bar(r[0], r[1], '#9AA4B2')).join('')}` : ''}
    <p class="kfaint">Each searched photo counts once, under its first reason.${tags.length ? ' Tags on all photos (a photo can have more than one): ' + tags.map(([k, n]) => esc(k) + ' ' + n.toLocaleString()).join(', ') + '.' : ''}${o.small ? ' A shoot is the photos of one subfolder and day; under the big shoot size (Keep searching › Big shoots) every photo is searched.' : ''}</p></section>`;
}
// One shoot per test (Ben, 2026-12-04): the folder split into shoots, tick which to test.
function btShootsHtml(t) {
  const S = t.shoots || [], fmt = ms => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const k = BT.bigFrom || 100;
  const row = s => `<label class="btshoot"><input type="checkbox" class="btshootck" value="${esc(s.key)}" ${s.n >= k ? 'checked' : ''}><span class="btshtb">${(s.tb || []).map(u => u ? `<img src="${u}" alt="">` : '<i></i>').join('')}</span><span class="kn1"><b>${s.from ? esc(fmt(s.from)) + (s.to - s.from > 60000 ? ' to ' + esc(new Date(s.to).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) : '') : 'No camera time' + (s.day ? ' · ' + esc(s.day) : '')}</b><span class="kfaint">${s.n.toLocaleString()} photos${s.folder ? ' · ' + esc(t.hide ? 'subfolder' : s.folder.replace(/\/$/, '')) : ''} · ${s.n >= k ? 'big shoot: Smart sorts it' : 'small: Smart would search every photo'}</span></span></label>`;
  return `<section class="card btrep" id="btShoots"><div class="kh2">This folder has ${S.length} shoots. Which should this test use?</div>
    <p class="kfaint">Smart is made for one big shoot of the same event. Testing one shoot shows best what it saves. Shoots are split by subfolder and by the camera time inside each photo: more than 2 hours apart starts a new shoot. The big ones are ticked.</p>
    <div class="btshoots">${S.map(row).join('')}</div>
    <div class="btwrow"><button class="btn kbtn primary big" data-act="btshoots" data-v="pick" id="btShootGo">${BTI.play}Test the ticked shoots</button><button class="btn kbtn" data-act="btshoots" data-v="all">Test the whole folder</button></div></section>`;
}
async function btReportHtml(t) {
  const r = await PP_BIGTEST.report(t), S = await btSettings(), k = await FC.keep();
  const all = r.all, saved = Math.max(0, all - r.smartN);
  const smartMs = r.perPhoto * r.smartN, fullMs = r.perPhoto * all;
  const cost = n => n / 1000 * S.price;
  const bar = (label, n, max, c) => `<div class="btbar"><span>${label}</span><i style="--w:${max ? Math.max(1, n / max * 100) : 0}%;--c:${c}"></i><b class="num">${n.toLocaleString()}</b></div>`;
  const missTxt = r.quick ? (r.est.low === r.est.high ? String(r.est.low) : r.est.low + ' to ' + r.est.high) : r.missed.toLocaleString();
  const row = e => `<tr class="${e.smart ? '' : 'miss'}${e.miss ? ' btclick' : ''}"${e.miss ? ` data-act="btexp" data-v="${esc(e.pk)}" title="Why Smart skipped it"` : ''}><td>${e.fthumb ? `<img src="${e.fthumb}" alt="">` : ''}</td><td><b class="btsite">${esc(e.site)}</b><span class="kfaint btu">${esc(String(e.url).slice(0, 90))}</span></td><td>${esc(e.fname)}${e.nf > 1 ? ` <span class="kfaint">+${e.nf - 1} more</span>` : ''}</td><td>${e.smart ? `<span class="tag ok">${btHow[e.how] || 'Smart'}</span>` : `<span class="tag warn">Missed by Smart</span> <span class="kfaint noprint">${BT.exp[e.pk] ? 'Hide why' : 'Why?'}</span>`}</td><td>${e.same ? 'Same' : 'Maybe'}</td></tr>
    ${e.miss && BT.exp[e.pk] ? `<tr class="miss btwhy"><td colspan="5"><div class="btwhyin">
      <span class="btfr">${e.fthumb ? `<img src="${e.fthumb}" alt="">` : '<i></i>'}<span>This frame</span></span>
      ${e.miss.lead ? `<span class="btfr lead">${e.miss.lead.tb ? `<img src="${e.miss.lead.tb}" alt="">` : '<i></i>'}<span>Its lead</span></span>` : ''}
      <div><b>Why Smart skipped it</b>${e.miss.lines.map(l => `<div>${esc(l)}</div>`).join('')}${e.miss.sim != null ? `<div class="kfaint">This frame looks ${e.miss.sim}% like the lead.</div>` : ''}</div></div></td></tr>` : ''}`;
  // 14: what if (Full check only: every frame was searched)
  const nowLeads = [2, 3].includes(+k.bigLeads) ? +k.bigLeads : 1, wk = BT.what[t.id] || nowLeads;
  const nowSets = BT_SETS[k.bigSets] ? k.bigSets : 'moment', ws = BT.whatSets[t.id] || (t.sort && t.sort.setMode) || 'strict';
  const nowTune = k.bigTune !== false, wt = BT.whatTune[t.id] != null ? BT.whatTune[t.id] : !!(t.sort && t.sort.tune);
  const W = !r.quick && r.pages ? PP_BIGTEST.whatIf(t, r, wk, ws, wt) : null;
  const what = r.quick ? `<section class="btsec noprint" id="btWhat"><div class="kh3">What if Smart searched more lead frames?</div><p class="kfaint">This needs a Full check, where every frame is searched. A Quick check only searched ${btRateTxt(r.rate)} of the rested frames.</p></section>`
    : !r.pages ? '' : `<section class="btsec noprint" id="btWhat"><div class="kh3">What if Smart grouped or searched differently?</div>
      <div class="btwrow"><span>Look-alike sets</span><span class="btseg" role="group" aria-label="How look-alike sets are grouped">${Object.keys(BT_SETS).map(m => `<button type="button" data-act="btwsets" data-v="${m}" aria-pressed="${m === ws}">${BT_SETS[m]}${m === nowSets ? ' (now)' : ''}</button>`).join('')}</span><span class="kfaint">Strict: only near-identical frames. By moment: frames taken within about a minute of each other. Loose: bigger sets, fewer searches.</span></div>
      <div class="btwrow"><span>Lead frames per look-alike set</span><span class="btseg" role="group" aria-label="Lead frames per set">${[1, 2, 3].map(n => `<button type="button" data-act="btwhat" data-v="${n}" aria-pressed="${n === wk}">${n}${n === nowLeads ? ' (now)' : ''}</button>`).join('')}</span><span class="kfaint">Replays this test's own results. No new searching.</span></div>
      <div class="btwrow"><span>Search more where Smart could miss</span><span class="btseg" role="group" aria-label="Safety rules">${[[false, 'Off'], [true, 'On']].map(([v, l]) => `<button type="button" data-act="btwtune" data-v="${v ? 1 : 0}" aria-pressed="${v === wt}">${l}${v === nowTune ? ' (now)' : ''}</button>`).join('')}</span><span class="kfaint">On: sets of 2 or 3 search every frame, shoots where nearly every photo is different search everything, and a frame less than 90% like its lead is searched too.</span></div>
      <p class="btverdict" id="btWhatV">${BT_SETS[ws]} sets (${W.sets.toLocaleString()}) with ${plural(wk, 'lead')} per set${wt ? ' and the safety rules' : ''}: Smart ${W.missed ? `would catch ${W.caught} of ${W.pages} pages` : `would catch all ${W.pages} pages`} with ${btPct(W.searches, W.all)}% of the searches.</p>
      <div class="ktiles2 cltiles4 bttiles">${clTile(KC.blue, KI.photo, W.all.toLocaleString() + ' → ' + W.searches.toLocaleString(), 'Searches', btPct(Math.max(0, W.all - W.searches), W.all) + '% fewer')}${clTile(KC.green, KI.clock, r.perPhoto ? btMin(W.msAll) + ' → ' + btMin(W.ms) : '…', 'Search time', 'at this test\'s speed')}${clTile(KC.teal, KI.copies, W.caught + ' of ' + W.pages, 'Pages caught', btPct(W.caught, W.pages) + '% caught')}${clTile(W.missed ? KC.amber : KC.green, W.missed ? BTI.x : BTI.check, String(W.missed), 'Missed', W.missed ? 'only found by searching every frame' : 'nothing missed')}</div>
      ${wk !== nowLeads || ws !== nowSets || wt !== nowTune ? `<div class="btwrow"><button class="btn kbtn" data-act="btuse" data-v="${wk}:${ws}:${wt ? 1 : 0}">Use ${BT_SETS[ws].toLowerCase()} sets, ${plural(wk, 'lead frame')} per set and safety rules ${wt ? 'on' : 'off'} for my real searches</button><span class="kfaint">Changes Keep searching › Big shoots for every client. Nothing changes until you press it.</span></div>` : ''}</section>`;
  // 11: look-alike sets
  const gallery = r.gallery.length ? `<section class="btsec btfull" id="btSets"><div class="kh3">${r.gallery.length === 1 ? 'One' : r.gallery.length === 2 ? 'Two' : 'Three'} of the ${r.sets.toLocaleString()} look-alike sets</div><div class="btsets">${r.gallery.map((g, i) => `<div class="btset"><span class="kfaint">Set ${i + 1} · ${plural(g.n, 'frame')}</span>${g.frames.map(f => `<span class="btfr${f.lead ? ' lead' : f.label === 'Rested' ? ' dim' : ''}"><img src="${f.tb}" alt="${esc(f.name)}"><span>${esc(f.label)}</span></span>`).join('')}${g.n > g.frames.length ? `<span class="kfaint">+${g.n - g.frames.length} more</span>` : ''}</div>`).join('')}</div><p class="kfaint">Smart searches the lead (blue) and the likely frames. The rested frames wait, unless the set's lead finds a copy.</p></section>` : '';
  // 9: a year
  const yr = S.year > 0 && r.all ? (() => {
    const share = r.smartN / r.all, ys = Math.round(S.year * share), per = r.perPhoto || BT_RATE;
    const h = n => (n * per / 3600000 >= 1 ? Math.round(n * per / 3600000).toLocaleString() + ' hours' : btMin(n * per));
    return `<table class="bttab num btyear"><thead><tr><th></th><th class="r">Every frame</th><th class="r">Smart</th><th class="r">Saved</th></tr></thead><tbody>
      <tr><td>Searches</td><td class="r">${S.year.toLocaleString()}</td><td class="r">${ys.toLocaleString()}</td><td class="r">${(S.year - ys).toLocaleString()}</td></tr>
      <tr><td>Search time on one PC</td><td class="r">${h(S.year)}</td><td class="r">${h(ys)}</td><td class="r">${h(S.year - ys)}</td></tr>
      ${S.price > 0 ? `<tr><td>Cost of a paid search tool</td><td class="r">${btUsd(cost(S.year))}</td><td class="r">${btUsd(cost(ys))}</td><td class="r">${btUsd(cost(S.year - ys))}</td></tr>` : ''}</tbody></table>
      <span class="kfaint">Uses this test's own rate: ${btPct(r.smartN, r.all)}% of frames searched, ${r.perPhoto ? Math.round(3600000 / r.perPhoto) : Math.round(3600000 / BT_RATE)} photos an hour.</span>`; })() : '';
  return `<section class="card btrep${t.hide ? ' bthid' : ''}" id="btReport">
    <div class="btrh"><div><div class="kfaint">PageProof · Smart big shoots test · ${r.quick ? 'Quick check (' + btRateTxt(r.rate) + ' of the rested frames)' : 'Full check'}</div><h2>${btName(t)}</h2><div class="kfaint">${r.frames.toLocaleString()} photos${t.shootsAll > 1 ? ' (' + t.shootsPicked + ' of ' + t.shootsAll + ' shoots in the folder)' : ''} · ${plural(r.sets, 'look-alike set')} · started ${esc(new Date(t.created).toLocaleString())}${r.finished ? '' : ' · <b>still running: numbers so far</b>'}</div></div>
      <div class="btra noprint"><label class="achk"><input type="checkbox" data-act="bthide" ${t.hide ? 'checked' : ''}> Hide the name</label>
        <details class="ddw right btdd"><summary class="btn kbtn primary">${BTI.print}Print or save as PDF</summary><div class="ddm"><button data-act="btprint" data-v="sum" id="btPrintSum">Summary · 1 page</button><button data-act="btprint" data-v="full" id="btPrintFull">Full report, with every copy</button></div></details>
        <details class="ddw right btdd"><summary class="btn kbtn">${BTI.down}Download</summary><div class="ddm"><button data-act="btcsv" data-v="nums" id="btCsvNums">The numbers (CSV)</button><button data-act="btcsv" data-v="copies" id="btCsvCopies">The copies list (CSV)</button></div></details></div></div>
    <p class="btverdict" id="btVerdict">${PP_BIGTEST.headline(r)}</p>
    <div class="ktiles2 bttiles bttiles5">
      ${clTile(KC.blue, KI.photo, all.toLocaleString() + ' → ' + r.smartN.toLocaleString(), 'Searches', `${btPct(saved, all)}% fewer with Smart`)}
      ${clTile(KC.green, KI.clock, r.perPhoto ? btMin(fullMs) + ' → ' + btMin(smartMs) : '…', 'Search time', 'at the speed measured in this test')}
      ${clTile(KC.teal, KI.copies, r.pages ? r.caught + ' of ' + r.pages : '0', 'Copies (pages) Smart caught', r.pages ? btPct(r.caught, r.pages) + '% caught' : 'none found')}
      ${clTile(r.missed || (r.quick && r.est.high) ? KC.amber : KC.green, r.missed ? BTI.x : BTI.check, missTxt, r.quick ? 'Missed by Smart (estimate)' : 'Missed by Smart', r.quick ? `from a ${btRateTxt(r.rate)} sample · ${r.missed} seen` : r.missed ? 'only found by searching every frame' : 'nothing missed')}
      ${clTile(KC.purple, BTI.coin, S.price > 0 ? btUsd(cost(all)) + ' → ' + btUsd(cost(r.smartN)) : '—', 'Cost of a paid search tool', S.price > 0 ? 'at ' + btUsd(S.price) + ' per 1,000 searches' : 'type a price below', ' id="btCost"')}</div>
    <div class="btwrow noprint"><label for="btPrice">Price per 1,000 searches ($)</label><input id="btPrice" class="btinp" type="number" min="0" step="0.01" value="${S.price}" data-act="btprice"><span class="kfaint">$3.50 is Google Cloud Vision's list price for Web Detection (after 1,000 free a month). Change it to your quote. It is a list price sum, not a bill.</span></div>
    <div class="btgrid"><div class="btcol"><div class="kh3">Searches</div>${bar('Every frame', all, all, '#9AA4B2')}${bar('Smart', r.smartN, all, KC.blue)}
      <div class="kh3">What Smart searched</div><ul class="btul"><li>${plural(r.leads, 'lead frame')} (one for each look-alike set)</li><li>${plural(r.likely, 'likely frame')} (edited, captioned, rated, cropped, renamed or in a Selects folder)</li><li>${plural(r.wokenN, 'frame')} of ${plural(r.hitSets, 'set')} woken because a lead or likely frame found a copy</li><li>${plural(Math.max(0, all - r.smartN), 'frame')} rested (no search of their own)</li></ul></div>
      <div class="btcol"><div class="kh3">How the test worked</div><ol class="btul"><li>PageProof read the folder and sorted it the Smart way, exactly as it sorts a client's shoot.</li><li>Search 1 searched only the frames Smart would search.</li><li>${r.quick ? `Search 2 searched ${btRateTxt(r.rate)} of the other frames, picked at random, once. Its misses are scaled up to the whole folder, with a range.` : 'Search 2 searched every other frame, once.'}</li><li>A copy page found in search 2 that Smart's frames never found counts as missed. A set whose lead found a copy counts as searched by Smart, because Smart wakes that set.</li></ol>
      <p class="kfaint">Copies are pages the search kept as Same or Maybe. Times are the searches' own times on this computer (${r.perPhoto ? Math.round(r.perPhoto / 1000) + ' s a photo' : 'not measured yet'}). These photos were not added to any client and nothing was changed in Drive.</p></div></div>
    <section class="btsec btfull${S.year ? '' : ' noprint'}" id="btYear"><div class="kh3">What this means over a year</div><div class="btwrow noprint"><label for="btYearN">Shoot photos per year</label><input id="btYearN" class="btinp" type="number" min="0" step="100" value="${S.year || ''}" placeholder="e.g. 40000" data-act="btyear"><span class="kfaint">${S.year ? 'Saved for every test.' : 'Type how many shoot photos come in a year, and the report does the sum.'}</span></div>${yr}</section>
    ${btWhyHtml(t)}
    ${gallery}
    ${what}
    ${r.rows.length ? `<section class="btsec btfull"><div class="kh3">Copies found (${r.pages})${r.missed ? ' <span class="kfaint noprint" style="font-weight:400">· click a missed page to see why Smart skipped it</span>' : ''}</div><table class="bttab"><thead><tr><th></th><th>Page</th><th>Frame</th><th>Found by</th><th>Match</th></tr></thead><tbody>${r.rows.slice(0, 400).map(row).join('')}</tbody></table>${r.rows.length > 400 ? `<p class="kfaint">The first 400 of ${r.rows.length.toLocaleString()} pages. The copies list download has all of them.</p>` : ''}</section>` : ''}
    ${r.bad ? `<p class="kfaint">${plural(r.bad, 'photo')} could not be opened and ${r.bad === 1 ? 'was' : 'were'} left out.</p>` : ''}
  </section>`;
}

// 7: one report for several tests
async function btCombinedHtml(ids) {
  const ts = (await Promise.all(ids.map(id => PP_BIGTEST.get(id)))).filter(Boolean);
  const rs = await Promise.all(ts.map(t => PP_BIGTEST.report(t)));
  const S = await btSettings();
  const sum = f => rs.reduce((a, r) => a + f(r), 0);
  const tot = { frames: sum(r => r.frames), all: sum(r => r.all), smart: sum(r => r.smartN), pages: sum(r => r.pages), caught: sum(r => r.caught), missed: sum(r => r.missed), ms: sum(r => r.perPhoto * r.all), msS: sum(r => r.perPhoto * r.smartN) };
  const anyQuick = rs.some(r => r.quick), hide = ts.some(t => t.hide);
  const verdict = !tot.pages ? `Across ${plural(ts.length, 'test')}, no copies were found.` : `Across ${plural(ts.length, 'test')}, Smart caught ${tot.caught} of ${tot.pages} pages (${btPct(tot.caught, tot.pages)}%) with ${btPct(tot.smart, tot.all)}% of the searches.` + (anyQuick ? ' Quick checks searched a sample (' + [...new Set(rs.filter(r => r.quick).map(r => btRateTxt(r.rate)))].join(' or ') + ') of their rested frames, so their misses are estimates.' : '');
  const mt = r => (r.quick ? 'about ' + r.est.mid : String(r.missed));
  return `<section class="card btrep${hide ? ' bthid' : ''}" id="btReport">
    <div class="btrh"><div><div class="kfaint">PageProof · Smart big shoots test</div><h2>All tests together</h2><div class="kfaint">${plural(ts.length, 'test')} · ${tot.frames.toLocaleString()} photos</div></div>
      <div class="btra noprint"><button class="btn kbtn" data-act="btcsv" data-v="combined">${BTI.down}Download the numbers</button><button class="btn kbtn primary" data-act="btprint" data-v="full">${BTI.print}Print or save as PDF</button></div></div>
    <p class="btverdict" id="btVerdict">${verdict}</p>
    <div class="ktiles2 bttiles bttiles5">
      ${clTile(KC.blue, KI.photo, tot.all.toLocaleString() + ' → ' + tot.smart.toLocaleString(), 'Searches', btPct(tot.all - tot.smart, tot.all) + '% fewer with Smart')}
      ${clTile(KC.green, KI.clock, tot.ms ? btMin(tot.ms) + ' → ' + btMin(tot.msS) : '…', 'Search time', 'at each test\'s own speed')}
      ${clTile(KC.teal, KI.copies, tot.caught + ' of ' + tot.pages, 'Pages Smart caught', btPct(tot.caught, tot.pages) + '% caught')}
      ${clTile(tot.missed ? KC.amber : KC.green, tot.missed ? BTI.x : BTI.check, tot.missed.toLocaleString(), 'Missed by Smart', anyQuick ? 'seen in the searches' : 'only found by searching every frame')}
      ${clTile(KC.purple, BTI.coin, S.price > 0 ? btUsd(tot.all / 1000 * S.price) + ' → ' + btUsd(tot.smart / 1000 * S.price) : '—', 'Cost of a paid search tool', 'at ' + btUsd(S.price) + ' per 1,000 searches')}</div>
    <table class="bttab num" id="btAllTab"><thead><tr><th>Test</th><th class="r">Photos</th><th class="r">Searches with Smart</th><th class="r">Pages caught</th><th class="r">Missed</th></tr></thead><tbody>
      ${ts.map((t, i) => { const r = rs[i]; return `<tr><td>${btName(t, i + 1)}${r.quick ? ' <span class="kfaint">Quick check</span>' : ''}${r.finished ? '' : ' <span class="kfaint">still running</span>'}</td><td class="r">${r.frames.toLocaleString()}</td><td class="r">${r.smartN.toLocaleString()} (${btPct(r.smartN, r.all)}%)</td><td class="r">${r.caught} of ${r.pages}</td><td class="r">${mt(r)}</td></tr>`; }).join('')}
      <tr class="tot"><td>All ${ts.length === 2 ? 'both' : ts.length}</td><td class="r">${tot.frames.toLocaleString()}</td><td class="r">${tot.smart.toLocaleString()} (${btPct(tot.smart, tot.all)}%)</td><td class="r">${tot.caught} of ${tot.pages}</td><td class="r">${tot.missed}</td></tr></tbody></table>
    <p class="kfaint">Each test sorted its folder the Smart way, searched Smart's frames first and then the other frames. None of these photos were added to any client and nothing was changed in Drive.</p></section>`;
}

// 2: the plan, once the folder is sorted
async function btPlanHtml(t) {
  const P = await PP_BIGTEST.plan(t), first = t.first, H = await btHours();
  const cur = (t.mode || BT.mode) === 'full' ? 'full' : 'quick:' + ([5, 10].includes(+t.rate) ? +t.rate : BT_SAMPLE);
  const radio = (v, title, txt) => `<label class="btradio${v === cur ? ' sel' : ''}"><input type="radio" name="btMode" value="${v}" ${v === cur ? 'checked' : ''}><span><b>${title}</b><span class="kfaint">${txt}</span></span></label>`;
  const opt = ms => `about ${btMin(ms)} of searching · ${btEta(ms, H)}`;
  // 5: photos get ready in the background while this plan is shown.
  const busy = BT.busyId === t.id, need = PP_BIGTEST.needs(t).length, ready = PP_BIGTEST.needs(t).filter(f => f.job).length;
  const readyLine = busy ? `<section class="card btrun btready" id="btRun" data-busy="${esc(t.id)}">${kSq(KC.blue, BTI.folder, 36)}<div><b id="btBusyTxt">${esc(btBusyLine())}</b><span id="btBusyWhy">${esc(BT.why || '')}</span><div class="kbarline"><i id="btBusyBar" style="width:${btPct(BT.n, BT.of)}%"></i></div></div></section>`
    : P.ready ? `<p class="kfaint btreadyp">${P.ready.toLocaleString()} of ${P.photos.toLocaleString()} photos are ready to search.${ready < need ? ' Start asks to read the folder again for the rest.' : ''}</p>` : '';
  const hrs = Array.from({ length: 25 }, (_, h) => h);
  const sel = (id, v, list) => `<select id="${id}" class="btinp" data-act="bthours" data-v="${id}">${list.map(h => `<option value="${h}" ${h === v ? 'selected' : ''}>${btHour(h)}</option>`).join('')}</select>`;
  return `${readyLine}<section class="card btrep" id="btPlan"><div class="kh2">Sorted. Ready to search?</div>
    <div class="ktiles2 cltiles4 bttiles">
      ${clTile(KC.blue, KI.photo, P.photos.toLocaleString(), 'Photos', P.bad ? plural(P.bad, 'photo') + ' could not be opened' : t.shootsAll > 1 ? t.shootsPicked + ' of ' + t.shootsAll + ' shoots' : 'all could be opened')}
      ${clTile(KC.teal, BTI.list, P.sets.toLocaleString(), 'Look-alike sets', 'grouped ' + (BT_SETS[t.sort && t.sort.setMode] || 'Strict').toLowerCase())}
      ${clTile(KC.green, BTI.play, P.smart.toLocaleString(), 'Smart searches', 'about ' + btMin(P.msSmart))}
      ${clTile(KC.grey, KI.photo, P.other.toLocaleString(), 'Other frames', 'about ' + btMin(P.msFull) + ' for all of them')}</div>
    ${btWhyHtml(t)}
    <div class="kh3">How thorough should this test be?</div>
    <div class="btradios">${radio('quick:10', 'Quick check, 1 in 10 · ' + opt(P.msSmart + P.msQuick10), `Searches the ${P.smart.toLocaleString()} Smart frames, then 1 in every 10 of the other frames (${P.sample10.toLocaleString()}), picked at random. The fastest; the report gives an estimate with a wider range.`)}
      ${radio('quick:5', 'Quick check, 1 in 5 · ' + opt(P.msSmart + P.msQuick), `Searches the ${P.smart.toLocaleString()} Smart frames, then 1 in every 5 of the other frames (${P.sample.toLocaleString()}), picked at random. The report gives an estimate with a range.`)}
      ${radio('full', 'Full check · ' + opt(P.msSmart + P.msFull), `Searches all ${P.photos.toLocaleString()} frames. The report gives exact numbers, and you can replay it with other Smart settings.`)}</div>
    <div class="btwrow btwork"><span>My PC is on from</span>${sel('btFrom', H.from, hrs.slice(0, 24))}<span>to</span>${sel('btTo', H.to, hrs.slice(1))}<select id="btWk" class="btinp" data-act="bthours" data-v="btWk"><option value="1" ${H.wk ? 'selected' : ''}>on weekdays</option><option value="0" ${H.wk ? '' : 'selected'}>every day</option></select></div>
    <p class="kfaint">The finish times count only those hours. When the PC is off, the searches wait, and they carry on by themselves when you open the browser again. The Smart side is searched first, so its answer comes before the end.</p>
    <p class="kfaint">Test searches run at the quick pace. If Google asks for a robot check, Google rests and the other sites carry on; the photos Google skipped are searched with Google again after its rest.</p>
    <label class="achk btfirst"><input type="checkbox" id="btFirst" ${first ? 'checked' : ''}> Test goes first: Keep searching waits until this test is done, so it finishes sooner</label>
    <span class="kfaint">Times are at ${P.measured ? 'the speed your last test measured' : 'about 80 photos an hour'}. Nothing has been searched yet.</span>
    <div class="btwrow"><button class="btn kbtn primary big" data-act="btgo" id="btGo">${BTI.play}Start the test</button><button class="btn kbtn" data-act="btdel" data-v="${esc(t.id)}">Pick a different folder</button></div></section>`;
}

async function btRowHtml(x, all) {
  const t = await PP_BIGTEST.get(x.id); if (!t) return '';
  const st = btState(t);
  let txt = '', bar = '';
  if (BT.busyId === t.id && t.sorted && !t.started && !BT.go[t.id]) { txt = 'Sorted · open it and press Start · photos getting ready: ' + BT.n.toLocaleString() + ' of ' + BT.of.toLocaleString(); bar = btPct(BT.n, BT.of); }
  else if (BT.busyId === t.id) { txt = BT.busy.replace(/^Step \d of 2: /, '') + ': ' + BT.n.toLocaleString() + ' of ' + BT.of.toLocaleString(); bar = btPct(BT.n, BT.of); }
  else if (BT.line.includes(t.id)) txt = 'Waiting its turn to be read';
  else if (st === 'reading' || st === 'preparing') txt = 'Stopped while reading its photos · open it to carry on';
  else if (st === 'shoots') txt = 'Read · open it and pick which shoot to test';
  else if (st === 'sorted') txt = 'Sorted · open it and press Start' + (t.frames.some(f => f.job) ? ' (photos getting ready)' : '');
  else if (st === 'running' || st === 'done') {
    const pr = await PP_BIGTEST.progress(t);
    if (pr.of && pr.n >= pr.of || st === 'done') txt = t.stopped ? 'Stopped · report of what was searched' : 'Report ready';
    else { txt = pr.n ? 'Searching: ' + pr.n.toLocaleString() + ' of ' + pr.of.toLocaleString() + ' done' : 'Searches waiting their turn'; bar = btPct(pr.n, pr.of); }
  }
  const pick = st === 'running' || st === 'done';
  return `<div class="btrow2">${pick ? `<input type="checkbox" class="btsel" data-act="btsel" data-v="${esc(t.id)}" aria-label="Add ${esc(t.name || 'this test')} to the combined report" ${BT.sel.has(t.id) ? 'checked' : ''}>` : '<span class="btsel"></span>'}
    <a class="btrow" href="#bigtest?id=${encodeURIComponent(t.id)}" data-act="btopen" data-v="${esc(t.id)}">${kSq(st === 'done' ? KC.green : st === 'running' ? KC.blue : KC.grey, BTI.test, 32)}<span class="kn1"><b>${esc(t.name || t.folder || 'Test shoot')}</b><span class="kfaint">${t.frames.length.toLocaleString()} photos · ${t.mode === 'quick' ? 'Quick check' : 'Full check'} · ${esc(new Date(t.created).toLocaleDateString())} · ${txt}</span>${bar !== '' ? `<span class="kbarline"><i style="width:${bar}%"></i></span>` : ''}</span>${BTI.chev}</a></div>`;
}

V.bigtest = async () => {
  const tests = await PP_BIGTEST.list();
  const one = routeArg('lib') || routeArg('all') || routeArg('id') || (BT.open && !routeArg('test'));
  const hd = one ? head('Tools', 'Big shoots test', 'Test Smart big shoots on a folder you pick. Its photos are not added to any client, Keep searching or the daily batch.')
    : head('Tools', 'Search fewer photos', 'How many photos of each shoot are worth searching, worked out from searches you already did.');
  // One client's test (Search fewer photos, ui/pp-fewer.js)
  if (routeArg('test')) { BT.open = ''; return hd + await fwTestPage(routeArg('test')); }
  if (routeArg('lib')) {
    BT.open = '';
    const s = await bsGet();
    return hd + `<div class="rvn kpn btpage"><div class="btback noprint"><a class="klink" href="#bigtest" data-act="btlist">‹ All tests</a></div>${s && s.walk ? await bsReportHtml(s) : await bsCardHtml()}</div>`;
  }
  const allIds = (routeArg('all') || '').split(',').filter(Boolean);
  if (allIds.length) {
    BT.open = '';
    return hd + `<div class="rvn kpn btpage"><div class="btback noprint"><a class="klink" href="#bigtest" data-act="btlist">‹ All tests</a></div>${await btCombinedHtml(allIds)}</div>`;
  }
  const id = routeArg('id') || BT.open || '';
  const t = id ? await PP_BIGTEST.get(id) : null;
  // ---- one test
  if (t) {
    BT.open = t.id;
    // Started while photos still get ready (Ben, 2026-12-04: the page did not show the searching):
    // the getting-ready line on top, and the searching card and report below it, as when running.
    const busyCard = () => `<section class="card btrun" id="btRun" data-busy="${esc(t.id)}">${kSq(KC.blue, BTI.folder, 36)}<div><b id="btBusyTxt">${esc(btBusyLine())}</b><span id="btBusyWhy">${esc(BT.why || '')} You can use other pages meanwhile; keep PageProof open until step 2 is done. After that the searches run in the background.</span><div class="kbarline"><i id="btBusyBar" style="width:${btPct(BT.n, BT.of)}%"></i></div></div><button class="btn kbtn" data-act="btstop">${BTI.stop}Stop</button></section>`;
    const busyTop = BT.busyId === t.id && t.started ? busyCard() : '';
    const st = busyTop ? 'running' : btState(t);
    let body = '';
    if (BT.busyId === t.id && t.sorted && !t.started && !BT.go[t.id]) {
      body = await btPlanHtml(t);          // 5: the photos get ready behind the plan
    } else if (BT.busyId === t.id && !busyTop) {
      body = busyCard();
    } else if (BT.line.includes(t.id)) {
      body = `<section class="card btrun" id="btRun">${kSq(KC.grey, BTI.list, 36)}<div><b>Waiting its turn to be read</b><span>Another test is reading its photos. This one starts by itself after it. Keep this page open.</span></div><button class="btn kbtn" data-act="btunline" data-v="${esc(t.id)}">Take it out of the line</button></section>`;
    } else if (st === 'shoots') {
      BT.bigFrom = [50, 100, 200].includes(+(await FC.keep()).bigFrom) ? +(await FC.keep()).bigFrom : 100;
      body = btShootsHtml(t);
    } else if (st === 'sorted') {
      body = await btPlanHtml(t);
    } else if (st === 'running' || st === 'done') {
      const pr = await PP_BIGTEST.progress(t);
      const fin = pr.of && pr.n >= pr.of;
      if (fin && t.state !== 'done') { t.state = 'done'; t.done = new Date().toISOString(); await PP_BIGTEST.put(t); await PP_BIGTEST.setFirst(t.id, false); }
      const first = await PP_BIGTEST.isFirst(t.id);
      const rate = (await FC.meta.get('bigTestRate').catch(() => 0)) || BT_RATE, H = await btHours();
      const left = (pr.of - pr.n) * rate, left1 = (pr.of1 - pr.n1) * rate;
      // 4: overnight pauses, and when each side is done in work hours. 7: Smart's answer first.
      const gap = pr.gap && Date.now() - pr.gap.to < 3 * 86400000 ? `<span class="btgap">Paused from ${btWhen(new Date(pr.gap.from))} to ${btWhen(new Date(pr.gap.to))} while the PC or browser was off, then carried on by itself.</span>` : '';
      const side1 = pr.of1 && pr.n1 >= pr.of1 ? `<span class="tag ok">Smart side done</span> Its answer is in the report below. ` : pr.of1 ? `Smart side: ${pr.n1.toLocaleString()} of ${pr.of1.toLocaleString()}, ${btEta(left1, H)}. ` : '';
      body = `${fin || st === 'done' ? '' : `<section class="card btrun" id="${busyTop ? 'btRunS' : 'btRun'}">${kSq(KC.blue, BTI.play, 36)}<div><b>Searching: ${pr.n.toLocaleString()} of ${pr.of.toLocaleString()} photos done · ${left < 60000 ? 'under a minute' : 'about ' + btMin(left)} of searching left, ${btEta(left, H)}</b><span>${side1}${first ? 'Keep searching is waiting. It starts again by itself when this test is done.' : 'The Smart frames go first, then the other frames. It runs in the background like any big search (see All searches), so this page can be closed. Keep the browser open.'}</span>${gap}<div class="kbarline"><i style="width:${btPct(pr.n, pr.of)}%"></i></div></div><label class="achk btsw"><input type="checkbox" data-act="btfirst" id="btFirstRun" ${first ? 'checked' : ''}> Test goes first</label><button class="btn kbtn" data-act="btstop">${BTI.stop}Stop the test</button></section>`}
        ${await btReportHtml(t)}`;
    } else {
      const remembered = !!(await PP_BIGTEST.folderOf(t.id));
      const at = t.frames.filter(f => f.read).length, ready = t.frames.filter(f => f.job || f.bad).length;
      body = `<section class="card btrun" id="btRun">${kSq(KC.amber, BTI.folder, 36)}<div><b>This test stopped at photo ${(t.sorted ? ready : at).toLocaleString()} of ${t.frames.length.toLocaleString()}${t.sorted ? ' (getting photos ready to search)' : ' (reading previews)'}</b><span>${remembered ? 'The folder is remembered. Your browser may ask you to allow reading it.' : 'Pick the same folder again to carry on where it stopped, or delete the test.'}</span></div>${remembered ? `<button class="btn kbtn primary" data-act="btcarry" data-v="${esc(t.id)}" id="btCarry">${BTI.play}Carry on</button>` : ''}<button class="btn kbtn${remembered ? '' : ' primary'}" data-act="btresume">${BTI.folder}Pick the folder again</button></section>
        ${t.jobs && (t.jobs[1] || []).length ? await btReportHtml(t) : ''}`;
    }
    return hd + `<div class="rvn kpn btpage"><div class="btback noprint"><a class="klink" href="#bigtest" data-act="btlist">‹ All tests</a><span class="sp"></span><button class="klink" data-act="btdel" data-v="${esc(t.id)}">Delete this test</button></div>${BT.err ? `<div class="kbar warn slim" id="btErr"><div><b>${esc(BT.err)}</b></div></div>` : ''}${busyTop}${body}</div>`;
  }
  BT.open = '';
  for (const s of [...BT.sel]) if (!tests.some(x => x.id === s)) BT.sel.delete(s);
  const rows = (await Promise.all(tests.map(x => btRowHtml(x)))).join('');
  const q = BT.mode === 'quick';
  // The Big shoots test now sits folded away under Search fewer photos (Ben's pick 10, 2026-12-21).
  return hd + await fwPage(`<section class="card btstart" id="btStart">${kSq(KC.blue, BTI.test, 48)}<div class="btst"><b>Start a test</b>
      <ol class="btul"><li>Pick a folder with one big shoot (for example a celebrity shoot from Drive). PageProof only reads it.</li><li>PageProof sorts it the Smart way and shows you the plan: how many searches and about how long.</li><li>You press Start. It searches the Smart frames first, then the other frames once.</li><li>You get a report you can print: searches saved, time and cost saved, and any copy Smart would have missed.</li></ol>
      <label class="btlab">Name for the report <input id="btName" type="text" maxlength="60" placeholder="e.g. Red carpet test A" value="${esc(BT.name)}"></label>
      <div class="btradios"><label class="btradio${q ? ' sel' : ''}"><input type="radio" name="btStartMode" value="quick" ${q ? 'checked' : ''}><span><b>Quick check</b><span class="kfaint">The Smart frames, then 1 in 5 or 1 in 10 of the other frames (you pick on the plan). Much faster; the misses are an estimate.</span></span></label>
        <label class="btradio${q ? '' : ' sel'}"><input type="radio" name="btStartMode" value="full" ${q ? '' : 'checked'}><span><b>Full check</b><span class="kfaint">Every frame. Exact numbers, and you can replay it with other Smart settings.</span></span></label></div>
      <label class="achk btauto"><input type="checkbox" id="btAuto" ${BT.auto ? 'checked' : ''}> Start searching by itself once it is sorted (skip the plan)</label>
      <p class="kfaint">${BT.busy ? 'Another test is reading its photos. A folder you pick now waits its turn, then starts by itself.' : 'You can pick more folders while a test runs: they line up and run one after another.'} Keep searching carries on at half speed meanwhile, unless a test goes first.</p>
      ${BT.err ? `<div class="kbar warn slim" id="btErr"><div><b>${esc(BT.err)}</b></div></div>` : ''}
      <button class="btn kbtn primary big" data-act="btpick">${BTI.folder}Pick the test folder</button></div></section>
    ${await bsCardHtml()}
    ${tests.length ? `<section class="card btlist" id="btList"><div class="btlh"><div class="kh2">Tests</div><span class="sp"></span>${tests.length > 1 ? `<span class="kfaint">Tick tests for one report</span><button class="btn kbtn" data-act="btall" id="btAll" ${BT.sel.size >= 2 ? '' : 'disabled'}>${BTI.list}Combined report${BT.sel.size >= 2 ? ' (' + BT.sel.size + ')' : ''}</button>` : ''}</div>${rows}</section>` : ''}`, !!(BT.busy || BT.err || BT.sel.size));
};
V.bigtest.after = () => {
  const m = document.getElementById('fwMore'); if (m) m.addEventListener('toggle', () => { FW.more = m.open; });
  const i = document.getElementById('btName'); if (i) i.addEventListener('input', () => { BT.name = i.value; });
  document.querySelectorAll('input[name="btStartMode"]').forEach(r => r.addEventListener('change', () => { BT.mode = r.value; document.querySelectorAll('input[name="btStartMode"]').forEach(x => x.closest('.btradio').classList.toggle('sel', x.checked)); }));
  document.querySelectorAll('input[name="btMode"]').forEach(r => r.addEventListener('change', () => { document.querySelectorAll('input[name="btMode"]').forEach(x => x.closest('.btradio').classList.toggle('sel', x.checked)); }));
  const a = document.getElementById('btAuto'); if (a) a.addEventListener('change', () => { BT.auto = a.checked; });
};

function btGo(h) { if (location.hash.slice(1) === h) render(true); else location.hash = h; }
// The busy line: "Step 1 of 2: …: 795 of 3,000 · about 1 min left"
function btBusyLine() {
  const r = BT.t0 && BT.n - (BT.n0 || 0) >= 10 ? (BT.n - (BT.n0 || 0)) / (Date.now() - BT.t0) : 0;
  return BT.busy + ': ' + BT.n.toLocaleString() + ' of ' + BT.of.toLocaleString() + (r ? ' · about ' + btMin((BT.of - BT.n) / r) + ' left' : '');
}
// 2026-12-04 (Ben: "moving between pages is incredibly slow" during step 1): progress used to redraw
// the whole page every 0.7 s, and that redraw was of whatever page was open (Copies found, Clients…).
// Now only the test card's own text and bar change, and only while the test page is shown.
// Other pages are left alone until you come back.
function btPaint(full) {
  if (state.shown !== 'bigtest') return;
  const card = document.getElementById('btRun'), txt = document.getElementById('btBusyTxt'), bar = document.getElementById('btBusyBar'), why = document.getElementById('btBusyWhy');
  if (!full && BT.busy && card && card.dataset.busy === BT.busyId && txt && bar) {
    txt.textContent = btBusyLine(); bar.style.width = btPct(BT.n, BT.of) + '%';
    if (why && !why.textContent.startsWith(BT.why)) return render(true);
    return;
  }
  const row = !BT.open && BT.busyId && document.querySelector(`#btList [data-v="${CSS.escape(BT.busyId)}"] .kbarline i`);
  if (!full && row) { row.style.width = btPct(BT.n, BT.of) + '%'; return; }
  render(true);
}
// Step 1 (read previews and sort), then the plan; Start runs step 2 (get photos ready, queue searches).
async function btRun(t, handles) {
  BT.stopAsk = false; BT.err = ''; BT.busyId = t.id;
  const stop = () => BT.stopAsk;
  try {
    if (!t.sorted) {
      BT.busy = 'Step 1 of 2: reading each photo\'s small preview'; BT.why = 'Quick: about 64 KB per photo. This sorts the folder into look-alike sets, lead frames and likely frames.'; BT.n = 0; BT.of = t.frames.length; btPaint(true);
      let last = 0;
      BT.t0 = Date.now(); BT.n0 = 0;
      await btPool(t.frames, BT_READ, async f => {
        if (BT.stopAsk) return;
        if (!f.read) { const h = handles.get(f.id); try { Object.assign(f, await PP_BIGTEST.readFrame(f.id, await h.getFile())); } catch (e) { f.bad = 1; } f.read = 1; }
        BT.n++; if (Date.now() - last > 700) { last = Date.now(); btPaint(); }
      });
      if (BT.stopAsk) { await PP_BIGTEST.put(t); return; }
      // One shoot per test: a folder with several shoots asks which to test first.
      if (!t.shootsDone) {
        const S = PP_BIGTEST.shootsOf(t.frames);
        if (S.length > 1) {
          BT.busy = 'Making small pictures of each shoot'; BT.why = 'A few photos of each shoot, so you can tell them apart.'; BT.n = 0; BT.of = S.length; btPaint(true);
          for (const s of S) {
            const pick = [0, 0.33, 0.66, 0.99].map(x => s.ids[Math.min(s.ids.length - 1, Math.floor(x * s.ids.length))]).filter((v, i, a) => a.indexOf(v) === i);
            s.tb = []; for (const id of pick) { const h = handles.get(id); s.tb.push(h ? await PP_BIGTEST.peek(await h.getFile()) : ''); }
            BT.n++; btPaint();
            if (BT.stopAsk) break;
          }
          t.shoots = S; t.state = 'shoots'; await PP_BIGTEST.put(t); return;
        }
        t.shootsDone = 1;
      }
      t.sort = await PP_BIGTEST.sortFrames(t.frames); t.sorted = 1; t.state = 'sorted';
      await PP_BIGTEST.put(t);
    }
    // The plan waits for Start (pick 2), but the photos get ready behind it (speed pick 5): their
    // searches are made and held, and Start queues them at once. "Skip the plan" starts by itself.
    if (t.auto && !t.started && !BT.go[t.id]) BT.go[t.id] = { auto: 1 };
    const go = () => { const g = BT.go[t.id]; if (g && !t.started) { BT.why = BT_WHY2; } return g || null; };
    BT.busy = t.started || BT.go[t.id] ? 'Step 2 of 2: getting each photo ready to search' : 'Getting the photos ready while you look at the plan';
    BT.why = t.started || BT.go[t.id] ? BT_WHY2 : 'Nothing is searched until you press Start. Getting the photos ready now means the searching starts at once.';
    BT.n = BT.n0 = t.frames.filter(f => f.job || f.bad).length; BT.of = t.frames.length; BT.t0 = Date.now(); btPaint(true);
    let last = 0;
    const ok = await PP_BIGTEST.prepareAndStart(t, handles, () => { BT.n++; if (Date.now() - last > 700) { last = Date.now(); btPaint(); } }, stop, go);
    if (ok) { t.state = 'running'; delete BT.go[t.id]; }
    else if (!t.started && !BT.stopAsk) t.state = 'sorted';
    await PP_BIGTEST.put(t);
  } catch (e) { BT.err = String(e.message || e); await PP_BIGTEST.put(t).catch(() => {}); }
  finally {
    // Deleted while it was reading: its last saves must not bring it back.
    if (BT.gone && BT.gone.has(t.id)) await PP_BIGTEST.drop(t.id).catch(() => {});
    BT.busy = ''; BT.busyId = ''; btPaint(true);
  }
}
const BT_WHY2 = 'Slower: each full photo is downloaded from Drive to make its search copy. The Smart frames go first and start searching right away (see All searches); the other frames join the line as they get ready.';
// 3: tests line up. One test reads its folder at a time; their searches line up behind each other.
function btQueue(t, handles) {
  BT.hmap[t.id] = handles;
  if (!BT.line.includes(t.id)) BT.line.push(t.id);
  btPump();
}
async function btPump() {
  if (BT.pumping) return;
  BT.pumping = true;
  try {
    while (BT.line.length) {
      const id = BT.line[0];
      const t = await PP_BIGTEST.get(id);
      if (t && BT.hmap[id]) await btRun(t, BT.hmap[id]);
      BT.line = BT.line.filter(x => x !== id);
    }
  } finally { BT.pumping = false; btPaint(true); }
}
async function btPickFolder() {
  try { return await window.showDirectoryPicker({ id: 'pageproof-bigtest', mode: 'read' }); }
  catch (e) { if (e && e.name === 'AbortError') return null; throw e; }
}
// 4: the remembered folder (asks the browser for read access again, one click).
async function btReopen(id) {
  const dir = await PP_BIGTEST.folderOf(id);
  if (!dir) return null;
  try {
    let p = await dir.queryPermission({ mode: 'read' });
    if (p !== 'granted') p = await dir.requestPermission({ mode: 'read' });
    return p === 'granted' ? dir : null;
  } catch (e) { return null; }
}
async function btUseFolder(t, dir) {
  const handles = new Map(await PP_BIGTEST.walk(dir, '', []));
  if (!t.frames.some(f => handles.has(f.id))) { BT.err = 'That is not the same folder: none of its photos match this test.'; render(true); return false; }
  await PP_BIGTEST.remember(t.id, dir);
  btQueue(t, handles);
  return true;
}
function btCsv(name, head, rows) {
  const q = v => { const s = String(v == null ? '' : v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n') + '\r\n'], { type: 'text/csv' }));
  a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const BT_NUM_HEAD = ['Test', 'Check', 'Photos', 'Look-alike sets', 'Searches, every frame', 'Searches with Smart', 'Copy pages found', 'Caught by Smart', 'Missed by Smart', 'Missed, estimate for the whole folder', 'Seconds per photo', 'Started', 'Finished'];
const btNumRow = (t, r, i) => [t.hide ? 'Test shoot' + (i ? ' ' + i : '') : t.name || t.folder || 'Test shoot', r.quick ? 'Quick (' + btRateTxt(r.rate) + ')' : 'Full', r.frames, r.sets, r.all, r.smartN, r.pages, r.caught, r.missed, r.quick ? r.est.low + ' to ' + r.est.high : r.missed, r.perPhoto ? Math.round(r.perPhoto / 1000) : '', t.created || '', r.finished ? (t.done || '') : 'still running'];
Object.assign(ACTS, {
  btpick: async () => {
    BT.err = '';
    const dir = await btPickFolder().catch(e => { BT.err = 'Could not open that folder: ' + (e.message || e); return null; });
    if (!dir) return render(true);
    const files = await PP_BIGTEST.walk(dir, '', []);
    if (!files.length) { BT.err = 'No photos in that folder.'; return render(true); }
    const handles = new Map(files);
    const t = { id: 'bt' + Date.now(), name: (BT.name || '').trim() || dir.name, folder: dir.name, created: new Date().toISOString(), state: 'reading', hide: false, mode: BT.mode, auto: BT.auto ? 1 : 0,
      frames: files.map(([rel]) => ({ id: rel, name: rel.split('/').pop(), folder: rel.slice(0, rel.lastIndexOf('/') + 1) })), jobs: { 1: [], 2: [] } };
    if (files.length >= BT_MAX) toast('Only the first ' + BT_MAX.toLocaleString() + ' photos are used for one test.');
    await PP_BIGTEST.put(t);
    await PP_BIGTEST.remember(t.id, dir);
    const waiting = BT.busy || BT.line.length;
    BT.name = '';
    if (waiting) { toast('Added to the line. It starts by itself after the test before it.'); btQueue(t, handles); return render(true); }
    BT.open = t.id;
    history.replaceState(null, '', '#bigtest?id=' + t.id);
    btQueue(t, handles);
  },
  btgo: async () => {
    const t = await PP_BIGTEST.get(BT.open); if (!t) return;
    const m = document.querySelector('input[name="btMode"]:checked'), f = document.getElementById('btFirst');
    const [mode, rate] = (m ? m.value : (t.mode || 'quick') + ':' + (t.rate || BT_SAMPLE)).split(':');
    const g = { mode: mode === 'full' ? 'full' : 'quick', rate: +rate || BT_SAMPLE, first: f && f.checked ? 1 : 0, auto: 1 };
    // 5: the photos are getting ready right now: Start queues their searches as soon as this chunk is ready.
    if (BT.busyId === t.id) { BT.go[t.id] = g; BT.busy = 'Step 2 of 2: getting each photo ready to search'; BT.why = BT_WHY2; toast('Starting. The ready photos start searching in a moment.'); return render(true); }
    // Every photo this test needs is ready already: start the searches without the folder.
    if (PP_BIGTEST.needs(t, g).every(x => x.job)) {
      Object.assign(t, g); await PP_BIGTEST.release(t); await PP_BIGTEST.put(t);
      toast('Started. The searches run in the background.'); return render(true);
    }
    BT.go[t.id] = g;
    Object.assign(t, g); await PP_BIGTEST.put(t);
    if (BT.hmap[t.id]) return btQueue(t, BT.hmap[t.id]);
    const dir = await btReopen(t.id) || await btPickFolder().catch(() => null);
    if (dir) await btUseFolder(t, dir); else { BT.err = 'PageProof needs to read the test folder again to start. Press Start and allow it.'; render(true); }
  },
  btshoots: async v => {
    const t = await PP_BIGTEST.get(BT.open); if (!t || !t.shoots) return;
    const keys = v === 'all' ? t.shoots.map(x => x.key) : [...document.querySelectorAll('#btShoots .btshootck:checked')].map(x => x.value);
    if (!keys.length) return toast('Tick at least one shoot, or press Test the whole folder.');
    const pick = t.shoots.filter(x => keys.includes(x.key)), ids = new Set(pick.flatMap(x => x.ids));
    t.allPhotos = t.frames.length; t.shootsPicked = pick.length; t.shootsAll = t.shoots.length;
    if (v !== 'all') t.frames = t.frames.filter(f => ids.has(f.id));
    delete t.shoots; t.shootsDone = 1; t.state = 'reading';
    await PP_BIGTEST.put(t);
    if (BT.hmap[t.id]) { btQueue(t, BT.hmap[t.id]); return render(true); }
    const dir = await btReopen(t.id) || await btPickFolder().catch(() => null);
    if (dir) await btUseFolder(t, dir); else { BT.err = 'PageProof needs to read the test folder again to go on. Press the button again and allow it.'; render(true); }
  },
  btcarry: async v => {
    const t = await PP_BIGTEST.get(v); if (!t) return;
    BT.err = '';
    const dir = await btReopen(t.id);
    if (!dir) { BT.err = 'Your browser did not allow reading the folder. Pick it again instead.'; return render(true); }
    await btUseFolder(t, dir);
  },
  btresume: async () => {
    const t = await PP_BIGTEST.get(BT.open); if (!t) return;
    const dir = await btPickFolder().catch(() => null); if (!dir) return;
    await btUseFolder(t, dir);
  },
  btunline: async v => { BT.line = BT.line.filter(x => x !== v); delete BT.hmap[v]; render(true); },
  btstop: async () => {
    if (BT.busyId && BT.busyId === BT.open) { BT.stopAsk = true; return; }
    const t = await PP_BIGTEST.get(BT.open); if (!t) return;
    await PP_BIGTEST.stopJobs(t);
    await PP_BIGTEST.setFirst(t.id, false);
    t.state = 'done'; t.stopped = new Date().toISOString(); await PP_BIGTEST.put(t);
    toast('Test stopped. The report shows what was searched so far.'); render(true);
  },
  btfirst: async (v, el) => { await PP_BIGTEST.setFirst(BT.open, !!(el && el.checked)); toast(el && el.checked ? 'Keep searching waits until this test is done.' : 'Keep searching carries on beside the test.'); render(true); },
  // The links change the address too (Ben, 2026-12-04: "All tests" did nothing while a test ran:
  // the page kept the test in its address, and nothing redrew).
  btopen: async v => { BT.open = v; BT.err = ''; btGo('bigtest?id=' + encodeURIComponent(v)); },
  btlist: async () => { FW.more = true; BT.open = ''; BT.err = ''; btGo('bigtest'); },
  btsel: async (v, el) => { if (el && el.checked) BT.sel.add(v); else BT.sel.delete(v); render(true); },
  btall: async () => { if (BT.sel.size < 2) return; location.hash = 'bigtest?all=' + [...BT.sel].map(encodeURIComponent).join(','); },
  btdel: async v => { if (BT.busyId === v) { BT.stopAsk = true; (BT.gone = BT.gone || new Set()).add(v); } delete BT.go[v]; BT.line = BT.line.filter(x => x !== v); delete BT.hmap[v]; BT.sel.delete(v); await PP_BIGTEST.drop(v); BT.open = ''; history.replaceState(null, '', '#bigtest'); toast('Test deleted. Its photos in Drive are untouched.'); render(true); },
  bthide: async () => { const t = await PP_BIGTEST.get(BT.open); if (!t) return; t.hide = !t.hide; await PP_BIGTEST.put(t); render(true); },
  btexp: async v => { BT.exp[v] = !BT.exp[v]; render(true); },
  btwhat: async v => { BT.what[BT.open] = +v; render(true); },
  btwsets: async v => { if (BT_SETS[v]) BT.whatSets[BT.open] = v; render(true); },
  btwtune: async v => { BT.whatTune[BT.open] = String(v) === '1'; render(true); },
  btuse: async v => {
    const [a, b, c] = String(v).split(':'), n = [1, 2, 3].includes(+a) ? +a : 1, sets = BT_SETS[b] ? b : null;
    const g = sets ? { bigLeads: n, bigSets: sets } : { bigLeads: n };
    if (c === '0' || c === '1') g.bigTune = c === '1';
    await FC.setKeep(g);
    toast('Big shoots now use ' + (sets ? BT_SETS[sets].toLowerCase() + ' look-alike sets and ' : '') + plural(n, 'lead frame') + ' per set' + (g.bigTune != null ? ', safety rules ' + (g.bigTune ? 'on' : 'off') : '') + '. Sorting your shoots again…');
    try { await FC.sortShoots(true); } catch (e) { /* sorted again on the next client page */ }
    render(true);
  },
  bthours: async (v, el) => {
    const H = await btHours(), x = +(el && el.value);
    if (v === 'btFrom') H.from = x; else if (v === 'btTo') H.to = x; else H.wk = x === 1;
    if (H.to <= H.from) H.to = Math.min(24, H.from + 1);
    await FC.meta.set('bigTestHours', H); render(true);
  },
  btprice: async (v, el) => { const n = Math.max(0, parseFloat(el && el.value) || 0); await FC.meta.set('bigTestPrice', n); render(true); },
  btyear: async (v, el) => { const n = Math.max(0, Math.round(parseFloat(el && el.value) || 0)); await FC.meta.set('bigTestYear', n); render(true); },
  btprint: async v => {
    document.querySelectorAll('.btdd[open]').forEach(d => d.removeAttribute('open'));
    document.body.classList.add('btprinting'); document.body.classList.toggle('btsummary', v === 'sum');
    setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('btprinting', 'btsummary'), 500); }, 50);
  },
  btcsv: async v => {
    document.querySelectorAll('.btdd[open]').forEach(d => d.removeAttribute('open'));
    if (v === 'combined') {
      const ids = (routeArg('all') || '').split(',').filter(Boolean);
      const ts = (await Promise.all(ids.map(id => PP_BIGTEST.get(id)))).filter(Boolean);
      const rs = await Promise.all(ts.map(t => PP_BIGTEST.report(t)));
      return btCsv('PageProof_big_shoots_tests.csv', BT_NUM_HEAD, ts.map((t, i) => btNumRow(t, rs[i], i + 1)));
    }
    const t = await PP_BIGTEST.get(BT.open); if (!t) return;
    const r = await PP_BIGTEST.report(t);
    const nm = (t.hide ? 'test' : String(t.name || t.folder || 'test')).replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'test';
    if (v === 'nums') return btCsv('PageProof_big_shoots_test_' + nm + '.csv', BT_NUM_HEAD, [btNumRow(t, r)]);
    btCsv('PageProof_big_shoots_test_' + nm + '_copies.csv', ['Test', 'Site', 'Page', 'Frame', 'Frames that found it', 'Found by', 'Match'],
      r.rows.map(e => [t.hide ? 'Test shoot' : t.name || t.folder, e.site, e.url, e.fname, e.nf, e.smart ? btHow[e.how] || 'Smart' : 'Missed by Smart', e.same ? 'Same' : 'Maybe']));
  },
});
// While a test runs, its page refreshes every 20 seconds.
// Live updates (Ben, 2026-12-04: "I had to refresh the page to see what it has searched"). Every
// 5 seconds the open test checks how far its searches are, and the page is drawn again when a
// search finished (at most every 10 seconds), so the numbers and the report keep up by themselves.
// It used to wait 20 seconds, and not at all while photos were still getting ready.
const BT_LIVE = { n: -1, at: 0 };
async function btLive() {
  if (state.shown !== 'bigtest' || document.hidden) return;
  if (document.querySelector('#btReport input:focus, #btPlan input:focus, #btName:focus, #btShoots input:focus, #btPlan select:focus')) return;
  if (!BT.open) { if (!BT.busy && Date.now() - BT_LIVE.at > 20000) { BT_LIVE.at = Date.now(); render(true); } return; }
  const t = await PP_BIGTEST.get(BT.open).catch(() => null);
  if (!t || !t.started || (t.state === 'done' && t.told)) return;
  const pr = await PP_BIGTEST.progress(t);
  if (pr.n === BT_LIVE.n || Date.now() - BT_LIVE.at < 10000) return;
  BT_LIVE.n = pr.n; BT_LIVE.at = Date.now();
  if (state.shown === 'bigtest' && BT.open === t.id) render(true);
}
setInterval(() => { btLive().catch(() => {}); }, 5000);
// Leaving the page while a test reads its folder: the browser asks first (the reading stops if you leave).
window.addEventListener('beforeunload', e => { if (BT.busy || BT.line.length) { e.preventDefault(); e.returnValue = ''; } });
// Tools › All tools: a small card for the test.
async function btToolCard() {
  return `<a class="card tn-tile" id="btTool" href="#bigtest">${kSq(KC.grey, BTI.test, 48)}<span class="kn1"><b>Search fewer photos</b><span class="w">See how many photos of each shoot are worth searching, client by client.</span><span class="tk">Takes: Searches you already did</span></span>${TLI.chev}</a>`;
}
