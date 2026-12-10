// Tools › Big shoots test › Savings across the whole library (Ben, 2026-12-04: "we have millions of
// images" and management wants to know what Smart big shoots would save on every batch).
// Reading every photo over Drive would take weeks, so this samples:
//  1 Count: list the file names of the picked library folder (no photo is opened). Each folder is
//    a shoot (a Selects or Outtakes subfolder belongs to its parent). Read-only, nothing written.
//  2 Sample: about 60 big shoots picked at random, bigger shoots more often (each photo has the same
//    chance). Up to 300 photos in a row of each are read (small previews only) and sorted the Smart
//    way, with no searching at all.
//  3 Scale: the share of photos Smart would rest, times every photo in big shoots, with a range.
//    Finished Big shoots tests add how many copy pages that might miss.
// It runs while PageProof is open; Stop or a restart keeps what was done, and Carry on goes on.
const BS = { busy: '', n: 0, of: 0, stop: false, hide: false, err: '' };
const BS_SAMPLE = 60, BS_BLOCK = 300, BS_KEY = 'bigSave';
async function bsGet() { return (await FC.meta.get(BS_KEY).catch(() => null)) || null; }
async function bsPut(s) { await FC.meta.set(BS_KEY, s); }
async function bsBigFrom() { const k = await FC.keep(); return [50, 100, 200].includes(+k.bigFrom) ? +k.bigFrom : 100; }
// Each folder right inside the picked folder is one client. With "Only Registered", a client's
// photos count only inside its "Registered…" folders (any spelling); a client with no such
// folder anywhere (Ben: one keeps his years of registered photos right in his main folder) counts
// all its photos.
const bsTop = path => String(path).split('/')[0] || '';
function bsShoots(s) {
  const W = s.walk, reg = W.reg || {}, out = [];
  let other = 0;
  for (const [path, n] of Object.entries(W.shoots)) {
    if (s.onlyReg && reg[bsTop(path)] && !/registered/i.test(path)) { other += n; continue; }
    out.push([path, n]);
  }
  const tops = [...new Set(Object.keys(W.shoots).map(bsTop))];
  return { list: out, other, noReg: s.onlyReg ? tops.filter(t => !reg[t]) : [] };
}
async function bsResolve(root, path) {
  let d = root;
  try { for (const seg of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(seg); return d; } catch (e) { return null; }
}
const bsHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// 1: count every photo by folder (names only).
async function bsCount(root, s) {
  const W = s.walk, mem = new Map([['', root]]);
  let last = Date.now();
  while (W.todo.length && !BS.stop) {
    const path = W.todo.pop();
    const dir = mem.get(path) || await bsResolve(root, path); mem.delete(path);
    if (!dir) { W.skipped++; continue; }
    let n = 0;
    try {
      for await (const [name, h] of dir.entries()) {
        if (h.kind === 'directory') { if (!name.startsWith('.')) { const p = path + name + '/'; W.todo.push(p); if (mem.size < 20000) mem.set(p, h); } }
        else if (RS_UTIL.IMAGE_EXT.test(name)) n++;
      }
    } catch (e) { W.skipped++; }
    W.dirs++;
    if (n) { const k = PP_BIGTEST.shootFolder(path); if (/registered/i.test(path)) { W.reg = W.reg || {}; W.reg[bsTop(path)] = 1; } W.shoots[k] = (W.shoots[k] || 0) + n; W.files += n; }
    BS.n = W.files;
    if (Date.now() - last > 4000) { last = Date.now(); await bsPut(s); bsPaint(); }
  }
  await bsPut(s);
  return !W.todo.length;
}
// 2: pick the sample. Systematic pick over the big shoots in a random order, by photo count.
function bsPick(s, bigFrom) {
  const big = bsShoots(s).list.filter(([, n]) => n >= bigFrom).sort((a, b) => bsHash(s.seed + a[0]) - bsHash(s.seed + b[0]));
  const tot = big.reduce((a, x) => a + x[1], 0);
  if (!tot) return [];
  if (big.length <= BS_SAMPLE) return big.map(([path, n]) => ({ path, n }));   // few enough: every big shoot
  const k = BS_SAMPLE, step = tot / k, start = (bsHash(s.seed) % 1000) / 1000 * step, out = [];
  let acc = 0, at = start;
  for (const [path, n] of big) {
    acc += n;
    while (at < acc && out.length < k) { if (!out.some(x => x.path === path)) out.push({ path, n }); at += step; }
  }
  return out;
}
async function bsReadOne(root, x, k, bigFrom) {
  const dir = await bsResolve(root, x.path);
  if (!dir) { x.err = 1; return; }
  const files = [];
  try { for await (const [name, h] of dir.entries()) if (h.kind === 'file' && /\.jpe?g$/i.test(name)) files.push([name, h]); } catch (e) { x.err = 1; return; }
  files.sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  // Up to 300 photos in a row (sets are made of frames next to each other).
  const from = files.length > BS_BLOCK ? bsHash(x.path) % (files.length - BS_BLOCK + 1) : 0, block = files.slice(from, from + BS_BLOCK);
  const frames = [];
  await btPool(block, BT_READ, async ([name, h]) => {
    if (BS.stop) return;
    try { const f = await PP_BIGTEST.readFrame(x.path + name, await h.getFile()); if (!f.bad) frames.push(f); } catch (e) { /* left out */ }
    BS.n++; bsPaint();
  });
  if (BS.stop) return;
  const wl = FC.bigWords(k.likelyWords, FC.BIG_WORDS_LIKELY), wr = FC.bigWords(k.restWords, FC.BIG_WORDS_REST);
  const leads = [2, 3].includes(+k.bigLeads) ? +k.bigLeads : 1, mode = FC.SET_MODES[k.bigSets] ? k.bigSets : 'moment';
  frames.sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));
  const r = FC.sortShoot(frames, Math.min(bigFrom, frames.length || 1), wl, wr, leads, mode, k.bigTune !== false);
  x.read = frames.length; x.sets = r.sets.length;
  x.rest = frames.filter(f => FC.resting(f, null, k)).length;
  x.leads = frames.filter(f => f.bigSet === f.id || f.lead2 || (f.keepOn && k.bigTune !== false)).length;
  x.likely = frames.filter(f => f.likelyWhy && f.likelyWhy.length && f.bigSet !== f.id).length;
  x.done = 1;
}
async function bsRun(root) {
  BS.stop = false; BS.err = '';
  const s = await bsGet(); if (!s) return;
  try {
    if (s.state === 'counting') {
      BS.busy = 'Step 1 of 2: counting the photos (file names only)'; BS.n = s.walk.files; BS.of = 0; bsPaint(true);
      const done = await bsCount(root, s);
      if (!done) { s.stopped = 1; await bsPut(s); return; }
      s.state = 'sampling'; s.counted = new Date().toISOString(); await bsPut(s);
    }
    if (s.state === 'sampling') {
      const k = await FC.keep(), bigFrom = await bsBigFrom();
      if (!s.sample) { s.sample = bsPick(s, bigFrom); s.bigFrom = bigFrom; await bsPut(s); }
      BS.busy = 'Step 2 of 2: sorting a sample of shoots (small previews only, no searching)';
      BS.of = s.sample.reduce((a, x) => a + Math.min(x.n, BS_BLOCK), 0); BS.n = s.sample.filter(x => x.done || x.err).reduce((a, x) => a + Math.min(x.n, BS_BLOCK), 0); bsPaint(true);
      for (const x of s.sample) {
        if (x.done || x.err) continue;
        if (BS.stop) break;
        await bsReadOne(root, x, k, bigFrom);
        await bsPut(s);
      }
      if (BS.stop) { s.stopped = 1; await bsPut(s); return; }
      s.state = 'done'; s.done = new Date().toISOString(); delete s.stopped; await bsPut(s);
    }
  } catch (e) { BS.err = String(e.message || e); }
  finally { BS.busy = ''; bsPaint(true); }
}

// 3: the numbers.
async function bsResult(s) {
  const W = s.walk, bigFrom = s.bigFrom || await bsBigFrom();
  const SH = bsShoots(s), shoots = SH.list.map(x => x[1]), P = shoots.reduce((a, n) => a + n, 0), big = shoots.filter(n => n >= bigFrom), B = big.reduce((a, n) => a + n, 0);
  const done = (s.sample || []).filter(x => x.done && x.read);
  const r = done.map(x => x.rest / x.read), k = r.length, mean = k ? r.reduce((a, v) => a + v, 0) / k : 0;
  const sd = k > 1 ? Math.sqrt(r.reduce((a, v) => a + (v - mean) ** 2, 0) / (k - 1)) : 0, half = k > 1 && k < big.length ? 1.96 * sd / Math.sqrt(k) * Math.sqrt(1 - k / big.length) : 0;   // every big shoot read: no sampling range
  const lo = Math.max(0, mean - half), hi = Math.min(1, mean + half);
  const rate = (await FC.meta.get('bigTestRate').catch(() => 0)) || BT_RATE, S = await btSettings();
  // Finished tests: copy pages missed per rested frame.
  let tPages = 0, tCaught = 0, tMissed = 0, tRest = 0, tests = 0;
  for (const x of await PP_BIGTEST.list()) {
    const t = await PP_BIGTEST.get(x.id); if (!t || t.state !== 'done') continue;
    const rp = await PP_BIGTEST.report(t); if (!rp.finished) continue;
    tests++; tPages += rp.pages; tCaught += rp.caught; tMissed += rp.quick ? rp.est.mid : rp.missed; tRest += rp.frames - rp.smartN;
  }
  return { other: SH.other, noReg: SH.noReg, P, B, small: P - B, shoots: shoots.length, bigShoots: big.length, bigFrom, k, mean, lo, hi, saved: mean * B, savedLo: lo * B, savedHi: hi * B,
    rate, price: S.price, read: done.reduce((a, x) => a + x.read, 0), tests, tPages, tCaught, missPer: tRest ? tMissed / tRest : null, sets: done.reduce((a, x) => a + x.sets, 0) };
}
const bsN = n => Math.round(n).toLocaleString();
const bsHours = ms => (ms >= 3600000 * 48 ? bsN(ms / 3600000) + ' hours (' + bsN(ms / 3600000 / 8) + ' work days)' : btMin(ms));
async function bsReportHtml(s) {
  const R = await bsResult(s);
  const pct = v => Math.round(v * 100) + '%';
  const range = (a, b) => (Math.round(a) === Math.round(b) ? bsN(a) : bsN(a) + ' to ' + bsN(b));
  const cost = n => btUsd(n / 1000 * R.price);
  const miss = R.missPer != null ? R.missPer * R.saved : null;
  const name = (x, i) => (BS.hide ? 'Shoot ' + (i + 1) : esc(x.path.replace(/\/$/, '')));
  const rows = (s.sample || []).map((x, i) => `<tr><td>${name(x, i)}</td><td class="r">${x.n.toLocaleString()}</td><td class="r">${x.done ? x.read.toLocaleString() : x.err ? 'could not open' : '…'}</td><td class="r">${x.done ? x.sets.toLocaleString() : ''}</td><td class="r">${x.done ? (x.read - x.rest).toLocaleString() : ''}</td><td class="r">${x.done && x.read ? pct(x.rest / x.read) : ''}</td></tr>`).join('');
  const verdict = R.k ? `Smart big shoots would skip about ${pct(R.mean)} of the photos in big shoots (between ${pct(R.lo)} and ${pct(R.hi)}): about ${range(R.savedLo, R.savedHi)} fewer searches every time the library is searched, out of ${bsN(R.P)} photos.` : 'The sample has not been sorted yet.';
  return `<section class="card btrep" id="btReport">
    <div class="btrh"><div><div class="kfaint">PageProof · Smart big shoots · whole library estimate</div><h2>Savings across the whole library</h2><div class="kfaint">${bsN(R.P)} photos in ${bsN(R.shoots)} folders · counted ${esc(new Date(s.counted || s.created).toLocaleDateString())} · sample of ${R.k} big shoots (${bsN(R.read)} photos sorted)${s.state !== 'done' ? ' · <b>still sorting: numbers so far</b>' : ''}</div></div>
      <div class="btra noprint"><label class="achk"><input type="checkbox" data-act="bshide" ${BS.hide ? 'checked' : ''}> Hide folder names</label><button class="btn kbtn" data-act="bscsv">${BTI.down}Download the numbers</button><button class="btn kbtn primary" data-act="btprint" data-v="full">${BTI.print}Print or save as PDF</button></div></div>
    <p class="btverdict" id="bsVerdict">${verdict}</p>
    <div class="ktiles2 cltiles4 bttiles bttiles5">
      ${clTile(KC.blue, KI.photo, bsN(R.P), 'Photos in the library', bsN(R.B) + ' in big shoots (' + pct(R.P ? R.B / R.P : 0) + ')')}
      ${clTile(KC.green, BTI.check, range(R.savedLo, R.savedHi), 'Searches saved', 'each time every photo is searched')}
      ${clTile(KC.teal, KI.clock, bsHours(R.saved * R.rate), 'Search time saved', 'on one PC at ' + Math.round(3600000 / R.rate) + ' photos an hour')}
      ${clTile(KC.purple, BTI.coin, R.price > 0 ? cost(R.savedLo) + ' to ' + cost(R.savedHi) : '—', 'Cost of a paid search tool saved', R.price > 0 ? 'at ' + btUsd(R.price) + ' per 1,000 searches' : 'set a price on a test report')}
      ${clTile(miss == null ? KC.grey : KC.amber, miss == null ? KI.photo : BTI.x, miss == null ? '—' : '≈ ' + bsN(miss), 'Copy pages Smart might miss', miss == null ? 'finish a Full check to add this' : 'from ' + plural(R.tests, 'finished test') + ': ' + R.tCaught + ' of ' + R.tPages + ' pages caught')}</div>
    <div class="btgrid"><div class="btcol"><div class="kh3">How this was worked out</div><ol class="btul">
      <li>PageProof listed the file names of the whole folder${s.onlyReg ? ' and counted only photos inside folders with "Registered" in their name' + (R.other ? ' (' + bsN(R.other) + ' other photos left out)' : '') + (R.noReg.length ? '. ' + plural(R.noReg.length, 'client folder') + ' had no Registered folder, so all their photos count' + (BS.hide ? '' : ': ' + esc(R.noReg.slice(0, 12).join(', ')) + (R.noReg.length > 12 ? '…' : '')) : '') : ''}. No photo was opened. Each folder counts as one shoot; a Selects or Outtakes folder counts with the folder it is in.</li>
      <li>${bsN(R.bigShoots)} shoots have ${R.bigFrom} photos or more (big shoots, ${bsN(R.B)} photos). The other ${bsN(R.small)} photos are in small shoots, which Smart searches in full, so they save nothing.</li>
      <li>${R.k} big shoots were picked at random, bigger shoots more often, so every photo had the same chance. Up to ${BS_BLOCK} photos in a row of each were read (small previews only) and sorted the Smart way, exactly as for a client. Nothing was searched.</li>
      <li>The share Smart would rest in the sample, times all photos in big shoots, gives the searches saved. The range is the 95% range from how much the sampled shoots differ.</li>
      ${R.missPer != null ? `<li>Copy pages at risk: in the finished Big shoots tests, Smart missed ${(R.missPer * 1000).toFixed(1)} copy pages per 1,000 rested photos. That rate times the rested photos gives the estimate.</li>` : ''}</ol></div>
      <div class="btcol"><div class="kh3">Keep in mind</div><ul class="btul"><li>Every repeat search round saves the same again: resting photos get one quick look a year instead of their own searches.</li><li>Times are at ${Math.round(3600000 / R.rate)} photos an hour on one PC${R.rate === BT_RATE ? ' (PageProof\'s usual pace)' : ' (measured by your last test)'}.</li><li>Big shoot size, grouping and lead frames follow Keep searching › Big shoots.</li></ul></div></div>
    <section class="btsec btfull"><div class="kh3">The sampled shoots</div><table class="bttab num"><thead><tr><th>Shoot</th><th class="r">Photos</th><th class="r">Sorted</th><th class="r">Look-alike sets</th><th class="r">Smart searches</th><th class="r">Rested</th></tr></thead><tbody>${rows}</tbody></table></section>
  </section>`;
}
// The card on the test list, and the report page (#bigtest?lib=1).
async function bsCardHtml() {
  const s = await bsGet();
  let body;
  if (BS.busy) body = `<div class="kbarline"><i id="bsBar" style="width:${BS.of ? btPct(BS.n, BS.of) : 0}%"></i></div><b id="bsTxt">${esc(bsLine())}</b><span class="kfaint">Keep PageProof open. You can use other pages meanwhile.</span><div class="btwrow"><button class="btn kbtn" data-act="bsstop">${BTI.stop}Stop</button></div>`;
  else if (!s) body = `<span class="kfaint">Counts every photo in a folder you pick (file names only), then sorts a random sample of about ${BS_SAMPLE} big shoots the Smart way, with no searching. Read-only. Counting takes about 30 minutes to 2 hours for a few million photos; the sample about 1 to 2 hours.</span><label class="achk"><input type="checkbox" id="bsReg" ${BS.reg === false ? '' : 'checked'}> Only photos inside "Registered" folders (any spelling). A client with no Registered folder counts all its photos.</label><span class="kfaint">Pick the folder whose subfolders are your clients.</span><div class="btwrow"><button class="btn kbtn primary" data-act="bsstart">${BTI.folder}Pick the top folder (all clients)</button></div>`;
  else if (s.state === 'done') body = `<span class="kfaint">${bsN(s.walk.files)} photos counted · ${(s.sample || []).filter(x => x.done).length} shoots sorted · ${esc(new Date(s.done).toLocaleString())}</span><div class="btwrow"><a class="btn kbtn primary" href="#bigtest?lib=1" data-act="bsopen">${BTI.list}Open the report</a><button class="btn kbtn" data-act="bsnew">Start over</button></div>`;
  else body = `<span class="kfaint">Stopped while ${s.state === 'counting' ? 'counting: ' + bsN(s.walk.files) + ' photos so far' : 'sorting the sample: ' + (s.sample || []).filter(x => x.done).length + ' of ' + (s.sample || []).length + ' shoots'}. It carries on where it stopped.</span><div class="btwrow"><button class="btn kbtn primary" data-act="bscarry">${BTI.play}Carry on</button>${s.state === 'sampling' ? `<a class="btn kbtn" href="#bigtest?lib=1" data-act="bsopen">Numbers so far</a>` : ''}<button class="btn kbtn" data-act="bsnew">Start over</button></div>`;
  return `<section class="card btstart" id="bsCard">${kSq(KC.green, BTI.coin, 48)}<div class="btst"><b>Savings across the whole library</b>${BS.err ? `<div class="kbar warn slim"><div><b>${esc(BS.err)}</b></div></div>` : ''}${body}</div></section>`;
}
function bsLine() { return BS.busy + ': ' + BS.n.toLocaleString() + (BS.of ? ' of ' + BS.of.toLocaleString() : ' photos so far'); }
let bsLast = 0;
function bsPaint(full) {
  if (state.shown !== 'bigtest') return;
  const txt = document.getElementById('bsTxt'), bar = document.getElementById('bsBar');
  if (!full && txt) { if (Date.now() - bsLast < 700) return; bsLast = Date.now(); txt.textContent = bsLine(); if (bar) bar.style.width = (BS.of ? btPct(BS.n, BS.of) : 0) + '%'; return; }
  if (full) render(true);
}
async function bsRoot(ask) {
  const dir = await RS_DB.get('handles', 'bs:lib').catch(() => null);
  if (!dir) return null;
  try { let p = await dir.queryPermission({ mode: 'read' }); if (p !== 'granted' && ask) p = await dir.requestPermission({ mode: 'read' }); return p === 'granted' ? dir : null; } catch (e) { return null; }
}
Object.assign(ACTS, {
  bsstart: async () => {
    BS.err = '';
    const reg = document.getElementById('bsReg'); BS.reg = reg ? reg.checked : true;
    const dir = await btPickFolder().catch(e => { BS.err = 'Could not open that folder: ' + (e.message || e); return null; });
    if (!dir) return render(true);
    await RS_DB.put('handles', 'bs:lib', dir).catch(() => {});
    await bsPut({ created: new Date().toISOString(), seed: String(Date.now()), root: dir.name, state: 'counting', onlyReg: BS.reg !== false, walk: { todo: [''], shoots: {}, files: 0, dirs: 0, skipped: 0 } });
    bsRun(dir);
  },
  bscarry: async () => {
    BS.err = '';
    const dir = await bsRoot(true);
    if (!dir) { BS.err = 'Your browser did not allow reading the folder. Press Carry on again and allow it, or start over.'; return render(true); }
    bsRun(dir);
  },
  bsstop: async () => { BS.stop = true; toast('Stopping. What was done is kept.'); },
  bsnew: async () => { if (BS.busy) return; await FC.meta.set(BS_KEY, null); render(true); },
  bsopen: async () => { BT.open = ''; btGo('bigtest?lib=1'); },
  bshide: async (v, el) => { BS.hide = !!(el && el.checked); render(true); },
  bscsv: async () => {
    const s = await bsGet(); if (!s) return;
    const R = await bsResult(s);
    btCsv('PageProof_library_savings.csv', ['Photos in the library', 'Photos in big shoots', 'Big shoots', 'Shoots sampled', 'Share rested (estimate)', 'Share rested, low', 'Share rested, high', 'Searches saved', 'Searches saved, low', 'Searches saved, high', 'Hours saved', 'Copy pages at risk (estimate)'],
      [[R.P, R.B, R.bigShoots, R.k, Math.round(R.mean * 1000) / 10 + '%', Math.round(R.lo * 1000) / 10 + '%', Math.round(R.hi * 1000) / 10 + '%', Math.round(R.saved), Math.round(R.savedLo), Math.round(R.savedHi), Math.round(R.saved * R.rate / 3600000), R.missPer == null ? '' : Math.round(R.missPer * R.saved)]]);
  },
});
window.addEventListener('beforeunload', e => { if (BS.busy) { e.preventDefault(); e.returnValue = ''; } });
