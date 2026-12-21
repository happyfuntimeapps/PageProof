// Big shoots test: the part shared by the test page (app.html#bigtest, ui/pp-bigtest.js) and the
// pinned search tab (runner.html, which says when a test is done, 2026-12-04 pick 6).
// Ben (2026-12-03): prove Smart big shoots works before the team and management rely on it.
// You pick a Drive folder by hand (a test shoot). Its photos never become client photos: they are
// not added to Clients, Keep searching or the daily batch, and nothing goes to Copies found.
// PageProof sorts the folder the Smart way, then runs two big searches side by side:
//   1. Smart: only the frames Smart would search (lead frames and likely frames)
//   2. Every frame: every other frame of the folder (Full check), or 1 in 5 of them (Quick check)
// The report then shows what Smart would have caught or missed, and the searches and time it saves.
// Drive is only read (the folder is picked read-only). Nothing in it is ever changed.
const BT_MAX = 3000, BT_JOB = 50, BT_READ = 8, BT_PREP = 3, BT_SAMPLE = 5, BT_RATE = 45000;
// Runs fn on every item, a few at a time (Drive answers each file slowly, but answers several at once).
async function btPool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

const PP_BIGTEST = (() => {
  const key = id => 'bigTest:' + id;
  async function list() { const l = await FC.meta.get('bigTests'); return Array.isArray(l) ? l : []; }
  async function get(id) { return id ? FC.meta.get(key(id)) : null; }
  async function put(t) {
    await FC.meta.set(key(t.id), t);
    const l = (await list()).filter(x => x.id !== t.id);
    l.unshift({ id: t.id, name: t.name, created: t.created, state: t.state, n: t.frames.length, folder: t.folder, mode: t.mode || 'full', stopped: t.stopped || '' });
    await FC.meta.set('bigTests', l.slice(0, 20));
  }
  async function drop(id) {
    const t = await get(id);
    if (t) await stopJobs(t);
    await FC.meta.set(key(id), null);
    await FC.meta.set('bigTests', (await list()).filter(x => x.id !== id));
    await RS_DB.del('handles', 'bt:' + id).catch(() => {});
    await setFirst(id, false);
  }
  // The test folder is remembered (read only), so a stopped test carries on with one click (pick 4).
  async function remember(id, dir) { try { await RS_DB.put('handles', 'bt:' + id, dir); } catch (e) { /* the folder is picked again instead */ } }
  async function folderOf(id) { try { return await RS_DB.get('handles', 'bt:' + id); } catch (e) { return null; } }
  // "Test goes first" (pick 5): Keep searching starts nothing new while this test searches.
  async function setFirst(id, on) {
    const l = ((await api.storage.local.get('fcTestFirst')).fcTestFirst || []).filter(x => x !== id);
    if (on) l.push(id);
    await api.storage.local.set({ fcTestFirst: l });
  }
  async function isFirst(id) { return ((await api.storage.local.get('fcTestFirst')).fcTestFirst || []).includes(id); }
  // Every photo file in the folder and its folders (read only).
  async function walk(dir, pre, out) {
    for await (const [name, h] of dir.entries()) {
      if (out.length >= BT_MAX) return out;
      if (h.kind === 'directory') { if (!name.startsWith('.')) await walk(h, pre + name + '/', out); }
      else if (RS_UTIL.IMAGE_EXT.test(name)) out.push([pre + name, h]);
    }
    return out;
  }
  // Step 1: read the small preview inside each photo (about 64 KB): its look, sharpness and file info.
  async function readFrame(rel, file) {
    const f = { id: rel, name: rel.split('/').pop(), folder: rel.slice(0, rel.lastIndexOf('/') + 1) };
    let r = null;
    if (/\.jpe?g$/i.test(f.name)) { try { r = await FC.previewRead(file); } catch (e) { r = null; } }
    if (r && r.info) f.info = r.info;
    if (r && r.look) { f.look = r.look; if (r.q) { f.lum = r.q.lum; f.sharp = r.q.sharp; } return f; }
    // No preview inside: a small drawing of the whole photo instead.
    try {
      const b = await createImageBitmap(file), k = Math.min(1, 320 / Math.max(b.width, b.height));
      const c = new OffscreenCanvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k)));
      c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); if (b.close) b.close();
      f.look = FC.lookOfBitmap(c); const q = FC.previewQuality(c); f.lum = q.lum; f.sharp = q.sharp;
      if (!f.info) f.info = { w: 0, h: 0 };
    } catch (e) { f.bad = 1; }
    return f;
  }
  // 2026-12-04 (Ben: "Would 1 shoot as a single test work better?"): a client folder often holds
  // several shoots. Split it by subfolder and by the camera time inside each photo: a gap of more
  // than 2 hours starts a new shoot. Photos without a camera time go by subfolder and the day in
  // their name. The test page lets you tick which shoots to test.
  const SHOOT_GAP = 2 * 3600000;
  // A Selects, Edited or Outtakes subfolder belongs to the shoot of the folder it is in.
  function shootFolder(folder) {
    const SUB_WORDS = new Set([...FC.BIG_WORDS_LIKELY, ...FC.BIG_WORDS_REST].map(w => w.toLowerCase()));
    const parts = String(folder || '').split('/').filter(Boolean);
    // Only a folder named by those words (Selects, Final Selects, Outtakes 2), not "Sep 6 Final".
    const only = seg => { const w = String(seg).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); return w.length && w.some(x => SUB_WORDS.has(x)) && w.every(x => SUB_WORDS.has(x) || /^\d+$/.test(x)); };
    while (parts.length && only(parts[parts.length - 1])) parts.pop();
    return parts.length ? parts.join('/') + '/' : '';
  }
  function shootsOf(frames) {
    const byFolder = new Map();
    for (const f of frames) { if (f.bad) continue; const k = shootFolder(f.folder); if (!byFolder.has(k)) byFolder.set(k, []); byFolder.get(k).push(f); }
    const out = [];
    for (const [folder, fs] of byFolder) {
      const timed = fs.filter(f => f.info && f.info.at).sort((a, b) => a.info.at - b.info.at), loose = fs.filter(f => !(f.info && f.info.at));
      let cur = null;
      for (const f of timed) {
        if (!cur || f.info.at - cur.to > SHOOT_GAP) { cur = { folder, from: f.info.at, to: f.info.at, ids: [] }; out.push(cur); }
        cur.ids.push(f.id); cur.to = f.info.at;
      }
      const byDay = new Map();
      for (const f of loose) { const d = FC.shootKey(f).split('|')[1] || ''; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(f.id); }
      for (const [d, ids] of byDay) out.push({ folder, from: 0, to: 0, day: d, ids });
    }
    out.sort((a, b) => (a.from || 9e15) - (b.from || 9e15) || String(a.folder).localeCompare(String(b.folder)));
    out.forEach((s, i) => { s.key = 's' + i; s.n = s.ids.length; });
    return out;
  }
  // A small picture of a photo from its built-in preview (about 64 KB read), for the shoot list.
  async function peek(file) {
    try {
      const pv = FC.exifPreview(await file.slice(0, 262144).arrayBuffer());
      const b = await createImageBitmap(pv ? pv.jpg : file);
      const k = Math.min(1, 120 / Math.max(b.width, b.height)), w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k));
      const turn = pv && pv.turn, side = turn === 6 || turn === 8, c = new OffscreenCanvas(side ? h : w, side ? w : h), x = c.getContext('2d');
      x.translate(c.width / 2, c.height / 2); x.rotate({ 3: Math.PI, 6: Math.PI / 2, 8: -Math.PI / 2 }[turn] || 0);
      x.drawImage(b, -w / 2, -h / 2, w, h); if (b.close) b.close();
      const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 });
      return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(''); fr.readAsDataURL(blob); });
    } catch (e) { return ''; }
  }
  // Why Smart searches each photo (Ben, 2026-12-04: 702 of 750 searched). Each Smart photo counts
  // once, under its first reason; tags counts every photo with that tag, searched or not.
  const whyKey = w => { w = String(w); return /^Folder: /.test(w) ? 'In a "' + w.slice(8) + '" folder' : /^Edited/.test(w) ? 'Edited' : /^Rated/.test(w) ? 'Star rating' : w; };
  function whyCounts(t) {
    const fr = t.frames.filter(f => !f.bad), o = { photos: fr.length, smart: 0, lead: 0, lead2: 0, small: 0, other: 0, keep: { small: 0, curated: 0, unlike: 0 }, likely: {}, tags: {}, rest: 0, soft: 0, word: 0 };
    for (const f of fr) {
      for (const w of f.why || []) { const k = whyKey(w); o.tags[k] = (o.tags[k] || 0) + 1; }
      if (f.ph === 1) {
        o.smart++;
        if (f.lead) o.lead++;
        else if (f.lead2) o.lead2++;
        else if (f.why && f.why.length) { const k = whyKey(f.why[0]); o.likely[k] = (o.likely[k] || 0) + 1; }
        else if (f.keepOn && o.keep[f.keepOn] != null) o.keep[f.keepOn]++;
        else if (!f.bigSet) o.small++;
        else o.other++;
      } else if (f.restWord) o.word++;
      else if (f.soft) o.soft++;
      else o.rest++;
    }
    return o;
  }
  // Sort the folder exactly the way Smart big shoots sorts a client's shoot.
  async function sortFrames(frames) {
    const k = await FC.keep();
    const bigFrom = [50, 100, 200].includes(+k.bigFrom) ? +k.bigFrom : 100;
    const leads = [2, 3].includes(+k.bigLeads) ? +k.bigLeads : 1;
    const setMode = FC.SET_MODES[k.bigSets] ? k.bigSets : 'moment';
    const wl = FC.bigWords(k.likelyWords, FC.BIG_WORDS_LIKELY), wr = FC.bigWords(k.restWords, FC.BIG_WORDS_REST);
    const shoots = new Map();
    for (const f of frames) { if (f.bad) continue; const s = FC.shootKey(f); if (!shoots.has(s)) shoots.set(s, []); shoots.get(s).push(f); }
    let sets = 0, big = 0;
    const tune = k.bigTune !== false;
    for (const ps of shoots.values()) { const r = FC.sortShoot(ps, bigFrom, wl, wr, leads, setMode, tune); if (r.big) { big++; sets += r.sets.length; } }
    for (const f of frames) {
      if (f.bad) { f.ph = 0; continue; }
      f.ph = FC.resting(f, null, k) ? 2 : 1;
      f.why = FC.likelyOf(f).slice(0, 3);
      f.lead = f.bigSet === f.id ? 1 : 0;
    }
    return { bigFrom, leads, setMode, tune, shoots: shoots.size, big, sets };
  }
  // The plan before any searching (pick 2): how many searches each side needs, and about how long.
  async function plan(t) {
    const ok = t.frames.filter(f => !f.bad), smart = ok.filter(f => f.ph === 1).length, other = ok.length - smart;
    const rate = (await FC.meta.get('bigTestRate').catch(() => 0)) || BT_RATE;
    const sample = Math.ceil(other / BT_SAMPLE), sample10 = Math.ceil(other / 10);
    return { photos: ok.length, bad: t.frames.length - ok.length, sets: (t.sort && t.sort.sets) || 0, smart, other, sample, sample10, rate, measured: rate !== BT_RATE,
      msSmart: smart * rate, msFull: other * rate, msQuick: sample * rate, msQuick10: sample10 * rate, ready: ok.filter(f => f.job).length };
  }
  // A stable random pick of 1 in 5 of the other frames for a Quick check (pick 1).
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  // The other frames in a fixed random order (a hash of the test and file name). Photos get ready in
  // this order, and a sample is its first part, so 1 in 10 is the first half of 1 in 5.
  const restOrder = t => t.frames.filter(f => !f.bad && (f.ph === 2 || f.ph === 3)).sort((a, b) => hash(t.id + a.id) - hash(t.id + b.id));
  const rateOf = t => (t.mode === 'quick' ? ([5, 10].includes(+t.rate) ? +t.rate : BT_SAMPLE) : 1);
  // The frames a Start with these settings needs ready (Smart frames, then the sample's part of the others).
  function needs(t, g = {}) {
    const x = { ...t, ...g }, order = restOrder(t), take = Math.ceil(order.length / rateOf(x));
    return [...t.frames.filter(f => !f.bad && f.ph === 1), ...(t.sampled ? order.filter(f => f.ph === 2) : order.slice(0, take))];
  }
  function sample(t) {
    if (t.sampled) return [];
    const order = restOrder(t), take = Math.ceil(order.length / rateOf(t)), out = [];
    order.forEach((f, i) => { f.ph = i < take ? 2 : 3; if (f.ph === 3 && f.job) out.push(f); });
    t.sampled = 1;
    return out;                                                // frames that were made ready but are not needed
  }
  // Step 2: get each photo ready (a search copy drawn from its pixels), at most 50 photos a search.
  // Smart frames first, then the other frames in their random order. Before Start (the plan is
  // shown) the searches are made but held (2026-12-04, Ben's speed pick 5); go() says when Start
  // was pressed, and then they are queued at once, Smart searches first.
  // Test searches run at the Quick pace (pick 6), unless a site asked for a robot check today.
  async function pace() {
    try { const ra = (await api.storage.local.get('fcRobotAt')).fcRobotAt || {}; const day = new Date().toDateString(); return Object.values(ra).some(at => at && new Date(at).toDateString() === day) ? 'normal' : 'quick'; }
    catch (e) { return 'normal'; }
  }
  async function release(t) {
    // Start pressed: drop the made-ready frames the sample does not need, then queue the held searches.
    const drop = sample(t);
    const byJob = new Map(); for (const f of drop) { if (!byJob.has(f.job)) byJob.set(f.job, new Set()); byJob.get(f.job).add(f.id); delete f.job; delete f.ji; }
    for (const ph of [1, 2]) {
      const keep = [];
      for (const id of t.jobs[ph] || []) {
        const j = await RS_DB.get('jobs', id).catch(() => null);
        if (!j) continue;
        if (byJob.has(id)) {
          j.pics = j.pics.filter(p => !byJob.get(id).has(p.btId)).map((p, i) => ({ ...p, i }));
          if (!j.pics.length) { await RS_DB.del('jobs', id).catch(() => {}); continue; }
          j.pics.forEach((p, i) => { const f = t.frames.find(x => x.id === p.btId); if (f) f.ji = i; });
          await RS_DB.put('jobs', id, j);
        }
        keep.push(id);
      }
      t.jobs[ph] = keep;
    }
    const held = new Set(t.held || []);
    for (const ph of [1, 2]) for (const id of t.jobs[ph]) if (held.has(id)) { const j = await RS_DB.get('jobs', id).catch(() => null); if (j) await RS_JOB.open(j, { quiet: true }); }
    t.held = []; t.started = t.started || new Date().toISOString();
    t.state = needs(t).every(f => f.job) ? 'running' : 'preparing';
    if (t.first) await setFirst(t.id, true);
    await put(t);
  }
  async function prepareAndStart(t, handles, onStep, stop = () => false, go = () => true) {
    t.jobs = t.jobs || { 1: [], 2: [] }; t.held = t.held || [];
    if (t.sampled && !t.started && !t.held.length && (t.jobs[1] || []).length) t.started = t.created;   // a test from before 4.133
    const want = () => { const g = go(); if (g && !t.started) return g; return null; };
    const startNow = async () => { const g = want(); if (g) { Object.assign(t, g); await release(t); } };
    await startNow();
    const speed = await pace();
    for (const ph of [1, 2]) {
      const todo = ph === 1 ? t.frames.filter(f => f.ph === 1 && !f.job && !f.bad) : restOrder(t).filter(f => !f.job && (!t.sampled || f.ph === 2));
      for (let i = 0; i < todo.length; i += BT_JOB) {
        if (stop()) return false;
        await startNow();
        const chunk = todo.slice(i, i + BT_JOB).filter(f => !t.sampled || f.ph === ph || (ph === 2 && f.ph === 2)), pics = [];
        if (t.sampled && ph === 2 && !chunk.length) break;
        const got = new Array(chunk.length);
        await btPool(chunk, BT_PREP, async (f, k) => {
          if (stop()) return;
          const h = handles.get(f.id);
          if (!h) { f.missing = 1; return; }
          try { const p = await RS_JOB.prepare(await h.getFile(), { btId: f.id }); if (p.error) f.bad = 1; else { got[k] = p; f.tb = await smallThumb(p.thumb); } }
          catch (e) { f.bad = 1; }
          onStep && onStep();
        });
        if (stop()) return false;
        pics.push(...got.filter(Boolean));
        if (!pics.length) continue;
        const job = await RS_JOB.create(pics, { kind: 'new', speed });
        if (!job) throw new Error('No search site is ticked. Tick at least one in Settings › Searching.');
        job.bigTest = { id: t.id, ph, part: t.jobs[ph].length + 1 };
        job.speed = speed;
        await RS_DB.put('jobs', job.id, job);
        pics.forEach((p, k) => { const f = t.frames.find(x => x.id === p.btId); if (f) { f.job = job.id; f.ji = k; } });
        t.jobs[ph].push(job.id);
        if (t.started) await RS_JOB.open(job, { quiet: true }); else t.held.push(job.id);
        await put(t);
        await startNow();
      }
    }
    await startNow();
    return !!t.started;
  }
  async function smallThumb(url) {
    try {
      const b = await createImageBitmap(await (await fetch(url)).blob()), k = Math.min(1, 96 / Math.max(b.width, b.height));
      const c = new OffscreenCanvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k)));
      c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      const bl = await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 });
      return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(bl); });
    } catch (e) { return ''; }
  }
  const jobIds = t => [...(t.jobs ? t.jobs[1] || [] : []), ...(t.jobs ? t.jobs[2] || [] : [])];
  async function stopJobs(t) {
    const ids = new Set(jobIds(t));
    const q = ((await api.storage.local.get('fcBgJobs')).fcBgJobs || []).filter(id => !ids.has(id));
    await api.storage.local.set({ fcBgJobs: q });
    for (const id of ids) { const j = await RS_DB.get('jobs', id).catch(() => null); if (j && !j.finished) { j.stoppedAt = new Date().toISOString(); j.finished = j.stoppedAt; await RS_DB.put('jobs', id, j); } }
  }
  // A link the search kept as a copy (Same or Maybe), the way the search results page counts it.
  function isCopy(l) {
    if (!l || !l.url) return false;
    try { if (typeof RS_LISTS !== 'undefined' && RS_LISTS.isHidden(l.site, l.url)) return false; } catch (e) { /* lists not read */ }
    if (l.rescued) return true;
    if (l.pct == null) return false;
    const v = PP_VERDICT.score(l);
    if (!['same', 'maybe'].includes(v)) return false;
    if (l.onPage === 'notSeen' || l.onPage === 'card') return false;
    return true;
  }
  const doneRun = p => Object.values(p.runs || {}).every(r => !['wait', 'go', 'captcha'].includes(r.state));
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
  const sim = (a, b) => (a && b && a.length === 16 && b.length === 16 ? Math.round((1 - FC.hamming(a, b) / 64) * 100) : null);
  // Why Smart skipped a frame that found a copy (pick 13).
  function missWhy(f, frames) {
    const lead = f.bigSet && f.bigSet !== f.id ? frames.find(x => x.id === f.bigSet) : null;
    const set = f.bigSet ? frames.filter(x => x.bigSet === f.bigSet && !x.bad) : [];
    const out = { lead: lead ? { name: lead.name, tb: lead.tb || '' } : null, setN: set.length, lines: [], sim: lead ? sim(f.look, lead.look) : null };
    if (f.restWord) out.lines.push(`It is in a folder named "${f.restWord}", and Smart rests frames in folders with that word.`);
    else if (f.soft) out.lines.push('It looked blurry, very dark or washed out in its small preview, so Smart rested it.');
    if (lead) out.lines.push(`It is in a look-alike set of ${set.length} frames. Its lead, ${lead.name}, was searched and found no copies, so the set stayed rested.`);
    else if (!f.restWord && !f.soft) out.lines.push('Smart rested it.');
    out.lines.push('Nothing marked it as likely: it was not edited, rated, captioned, cropped, renamed or in a Selects folder.');
    return out;
  }
  // The numbers: which pages each frame found, and what Smart alone would have caught.
  async function report(t) {
    const jobs = new Map();
    for (const id of jobIds(t)) jobs.set(id, await RS_DB.get('jobs', id).catch(() => null));
    const fr = t.frames.filter(f => !f.bad && !f.missing && f.job);
    const by = new Map(), pages = new Map();
    let t0 = { 1: Infinity, 2: Infinity }, t1 = { 1: 0, 2: 0 }, done = { 1: 0, 2: 0 }, of = { 1: 0, 2: 0 };
    for (const f of fr) {
      const j = jobs.get(f.job), p = j && j.pics[f.ji];
      of[f.ph]++;
      const st = { f, done: !!(p && doneRun(p)), pages: [] };
      if (p && st.done) {
        done[f.ph]++;
        if (p.t0) t0[f.ph] = Math.min(t0[f.ph], p.t0);
        for (const r of Object.values(p.runs || {})) if (r.at) t1[f.ph] = Math.max(t1[f.ph], r.at);
        for (const l of p.links || []) {
          if (!isCopy(l)) continue;
          const pk = FC.pageKey(l.url);
          if (!st.pages.includes(pk)) st.pages.push(pk);
          if (!pages.has(pk)) pages.set(pk, { pk, url: l.url, site: l.site || '', frames: [], same: false });
          const e = pages.get(pk); if (!e.frames.includes(f.id)) e.frames.push(f.id); if (PP_VERDICT.score(l) === 'same') e.same = true;
        }
      }
      by.set(f.id, st);
    }
    const quick = t.mode === 'quick';
    const of3 = t.frames.filter(f => f.ph === 3 && !f.bad).length;
    // Smart searches the lead and likely frames. A set whose Smart frame found a copy is woken:
    // its other frames are searched too (that is what Smart does when a lead finds a copy).
    const hitSets = new Set();
    for (const st of by.values()) if (st.f.ph === 1 && st.pages.length && st.f.bigSet) hitSets.add(st.f.bigSet);
    const how = f => f.ph === 1 ? (f.why && f.why.length ? 'likely' : (f.lead || f.lead2) ? 'lead' : f.keepOn ? 'safety' : 'small') : f.bigSet && hitSets.has(f.bigSet) ? 'woken' : 'rest';
    const smartF = new Set([...by.values()].filter(st => how(st.f) !== 'rest').map(st => st.f.id));
    for (const e of pages.values()) {
      e.smart = e.frames.some(id => smartF.has(id));
      const hs = e.frames.filter(id => smartF.has(id)).map(id => how(by.get(id).f));
      e.how = ['lead', 'likely', 'safety', 'small', 'woken'].find(h => hs.includes(h)) || 'rest';
    }
    const all = [...pages.values()], caught = all.filter(e => e.smart), missed = all.filter(e => !e.smart);
    const ms = ph => (t1[ph] && t0[ph] < Infinity ? Math.max(0, t1[ph] - t0[ph]) : 0);
    const n1 = done[1], n2 = done[2], wall = ms(1) + ms(2), perPhoto = (n1 + n2) ? wall / (n1 + n2) : 0;
    // Quick check: frames that were not sampled count for the every-frame side as the sample goes.
    const n3 = quick && of[2] ? Math.round(of3 * n2 / of[2]) : 0;
    const woken3 = quick && of[2] ? Math.round(t.frames.filter(f => f.ph === 3 && !f.bad && f.bigSet && hitSets.has(f.bigSet)).length * n2 / of[2]) : 0;
    const smartN = [...smartF].filter(id => by.get(id).done).length + woken3;
    const sets = new Set(fr.map(f => f.bigSet).filter(Boolean)).size;
    const finished = n1 === of[1] && n2 === of[2];
    // Quick check: the misses the 1-in-5 sample found, scaled to the whole folder, with a range.
    const factor = quick && of[2] ? (of[2] + of3) / of[2] : 1, m = missed.length;
    const est = quick ? { m, factor, mid: Math.round(m * factor), low: m ? Math.max(m, Math.floor(Math.max(0, m - 2 * Math.sqrt(m)) * factor)) : 0, high: m ? Math.ceil((m + 2 * Math.sqrt(m)) * factor) : Math.ceil(3 * factor) } : null;
    if (finished && perPhoto > 0) await FC.meta.set('bigTestRate', Math.round(perPhoto)).catch(() => {});
    const F = id => t.frames.find(f => f.id === id) || {};
    const rows = all.sort((a, b) => (a.smart - b.smart) || a.site.localeCompare(b.site)).map(e => {
      const f = F(e.frames[0]);
      return { ...e, fthumb: f.tb || '', fname: (e.frames[0] || '').split('/').pop(), nf: e.frames.length, miss: e.smart ? null : missWhy(f, t.frames) };
    });
    // A few real look-alike sets for the report (pick 11): the biggest sets with pictures.
    const groups = new Map();
    for (const f of t.frames) if (!f.bad && f.bigSet && f.tb) { if (!groups.has(f.bigSet)) groups.set(f.bigSet, []); groups.get(f.bigSet).push(f); }
    const gallery = [...groups.values()].filter(g => g.length >= 3).sort((a, b) => b.length - a.length).slice(0, 3).map(g => {
      g.sort(byName);
      const rank = f => (f.lead ? 0 : f.lead2 ? 1 : f.why && f.why.length ? 2 : 3);
      const show = g.slice().sort((a, b) => rank(a) - rank(b) || byName(a, b)).slice(0, 6).sort(byName);
      return { n: g.length, frames: show.map(f => ({ tb: f.tb, name: f.name, label: f.lead ? 'Lead' : f.lead2 ? 'Lead' : f.why && f.why.length ? 'Likely: ' + String(f.why[0]).toLowerCase() : f.ph === 1 && f.keepOn ? 'Searched too' : 'Rested', lead: !!(f.lead || f.lead2) })) };
    });
    return { rate: t.mode === 'quick' ? ([5, 10].includes(+t.rate) ? +t.rate : BT_SAMPLE) : 1, smartDone: !!(of[1] && done[1] === of[1]), frames: t.frames.filter(f => !f.bad && !f.missing).length, bad: t.frames.filter(f => f.bad || f.missing).length, sets, leads: fr.filter(f => f.lead || f.lead2).length, likely: fr.filter(f => f.why && f.why.length).length,
      ph1: of[1], ph2: of[2], of3, quick, n1, n2, n3, all: n1 + n2 + n3, smartN, wokenN: [...by.values()].filter(st => how(st.f) === 'woken').length + woken3, hitSets: hitSets.size,
      ms1: ms(1), ms2: ms(2), perPhoto, pages: all.length, caught: caught.length, missed: m, est, finished, gallery,
      framesWith: [...by.values()].filter(st => st.pages.length).length, fp: new Map([...by.values()].filter(st => st.done).map(st => [st.f.id, st.pages])), rows };
  }
  // The headline sentence (report, Windows notice and the combined report).
  function headline(r) {
    const pct = (a, b) => (b ? Math.round(a / b * 100) : 0), BT_SAMPLE = r.rate || 5;
    // Smart's answer first (speed pick 7): the Smart side is done, the other side still runs.
    if (!r.finished && r.ph1 && r.n1 === r.ph1) {
      const more = r.missed;
      return `Smart side done${r.ms1 ? ' after ' + (r.ms1 < 5400000 ? Math.round(r.ms1 / 60000) + ' min' : Math.round(r.ms1 / 360000) / 10 + ' hours') : ''}: Smart found ${r.caught === 1 ? '1 copy page' : r.caught + ' copy pages'} with ${r.smartN.toLocaleString()} searches. ${r.quick ? 'Sample' : 'Every frame'}: ${r.n2.toLocaleString()} of ${r.ph2.toLocaleString()} searched so far${more ? ', ' + (more === 1 ? '1 more page' : more + ' more pages') + ' found' : ''}. The full verdict comes when that side is done.`;
    }
    if (!r.pages && !(r.est && r.est.high)) return 'No copies were found in this folder, so there was nothing for Smart to miss.';
    if (!r.pages) return `No copies were found in the sample. Estimated for the whole folder: 0 to ${r.est.high} pages missed (from a 1 in ${BT_SAMPLE} sample).`;
    const s = `Smart caught ${r.caught} of ${r.pages} pages` + (r.missed || r.quick ? ` (${pct(r.caught, r.pages)}%)` : '') + ` with ${pct(r.smartN, r.all)}% of the searches.`;
    if (r.quick) return s + ` Estimated for the whole folder: ${r.est.low === r.est.high ? r.est.low : r.est.low + ' to ' + r.est.high} pages missed (from a 1 in ${BT_SAMPLE} sample).`;
    if (!r.missed) return `Smart caught every copy found: ${r.caught} of ${r.pages} pages, with ${pct(r.smartN, r.all)}% of the searches.`;
    return s + ` ${r.missed === 1 ? '1 page was' : r.missed + ' pages were'} only found by searching every frame.`;
  }
  // What if (pick 14, and speed pick 1): replay a finished Full check with other look-alike sets
  // (strict, by moment, loose) and 1, 2 or 3 lead frames per set. No new searching: every frame
  // was searched, so what each frame found is already known.
  function whatIf(t, r, n, mode, tune) {
    const fr = t.frames.filter(f => !f.bad && !f.missing && f.job && r.fp.has(f.id));
    const keepGroups = !mode || mode === ((t.sort && t.sort.setMode) || 'strict');
    // Smart's own frames that are not leads: likely frames and small shoots (rested-folder frames never).
    const S = new Set(fr.filter(f => f.ph === 1 && !f.lead && !f.lead2 && !f.keepOn && !(f.bigSet && f.restWord)).map(f => f.id));
    const sets = [];
    if (keepGroups) {
      const m = new Map();
      for (const f of fr) if (f.bigSet) { if (!m.has(f.bigSet)) m.set(f.bigSet, []); m.get(f.bigSet).push(f); }
      for (const [lid, g] of m) { const order = g.slice().sort(byName); sets.push({ ps: order, lead: order.find(f => f.id === lid) || FC.pickLead(order) }); }
    } else {
      const shoots = new Map();
      for (const f of fr) if (f.bigSet) { const k = FC.shootKey(f); if (!shoots.has(k)) shoots.set(k, []); shoots.get(k).push(f); }
      for (const g of shoots.values()) for (const s of FC.groupSets(g.slice().sort(byName), mode)) sets.push({ ps: s.ps, lead: FC.pickLead(s.ps) });
    }
    // Safety rules (FC.keepOnOf), worked out shoot by shoot.
    if (tune) {
      const byShoot = new Map();
      for (const s of sets) { const k = FC.shootKey(s.lead); if (!byShoot.has(k)) byShoot.set(k, []); byShoot.get(k).push(s); }
      for (const ss of byShoot.values()) for (const [id] of FC.keepOnOf(ss, ss.reduce((a, s) => a + s.ps.length, 0))) { const f = fr.find(x => x.id === id); if (f && !f.restWord && !f.soft) S.add(id); }
    }
    const setOf = new Map();
    sets.forEach((s, i) => { for (const f of s.ps) setOf.set(f.id, i); for (const id of FC.pickLeads(s.ps, s.lead, n)) { const f = s.ps.find(x => x.id === id); if (f && !f.restWord && !f.soft) S.add(id); } });
    const hit = new Set();
    for (const id of S) if ((r.fp.get(id) || []).length && setOf.has(id)) hit.add(setOf.get(id));
    const searched = new Set([...S, ...fr.filter(f => setOf.has(f.id) && hit.has(setOf.get(f.id))).map(f => f.id)]);
    const found = new Set(); for (const id of searched) for (const pk of r.fp.get(id) || []) found.add(pk);
    return { n, tune: !!tune, mode: mode || (t.sort && t.sort.setMode) || 'strict', sets: sets.length, searches: searched.size, all: fr.length, caught: found.size, pages: r.pages, missed: Math.max(0, r.pages - found.size), ms: searched.size * (r.perPhoto || 0), msAll: fr.length * (r.perPhoto || 0) };
  }
  // How far the searches are, and (speed pick 4) the latest long pause: the PC was off or the
  // browser closed, and the searches carried on by themselves afterwards.
  async function progress(t) {
    let n = 0, of = 0, run = 0, n1 = 0, of1 = 0;
    const ats = [];
    for (const id of jobIds(t)) {
      const j = await RS_DB.get('jobs', id).catch(() => null);
      if (!j) continue;
      const one = j.bigTest && j.bigTest.ph === 1;
      for (const p of j.pics) { of++; if (one) of1++; if (doneRun(p)) { n++; if (one) n1++; } for (const r of Object.values(p.runs || {})) if (r.at) ats.push(r.at); }
      if (!j.finished) run++;
    }
    ats.sort((a, b) => a - b);
    let gap = null;
    for (let i = 1; i < ats.length; i++) if (ats[i] - ats[i - 1] > 45 * 60000) gap = { from: ats[i - 1], to: ats[i] };
    return { n, of, run, n1, of1, last: ats[ats.length - 1] || 0, gap };
  }
  // The pinned search tab calls this when a search of a test ends: true once, when the whole test is done.
  async function finishCheck(id) {
    const t = await get(id);
    if (!t || t.told || t.stopped || !['running', 'done'].includes(t.state)) return null;
    const over = async ids => { for (const jid of ids) { const j = await RS_DB.get('jobs', jid).catch(() => null); if (!j || !(j.finished || j.pics.every(doneRun))) return false; } return true; };
    if (!(await over(jobIds(t)))) {
      // Smart's answer first (speed pick 7): one notice when the Smart side is done.
      if (t.told1 || !(t.jobs[1] || []).length || !(await over(t.jobs[1]))) return null;
      t.told1 = new Date().toISOString(); await put(t);
      return { t, r: await report(t), smart: true };
    }
    t.told = new Date().toISOString(); t.state = 'done'; t.done = t.done || t.told;
    await put(t);
    await setFirst(id, false);
    return { t, r: await report(t) };
  }
  return { pace, list, get, put, drop, remember, folderOf, setFirst, isFirst, walk, readFrame, sortFrames, plan, sample, needs, shootsOf, shootFolder, peek, whyCounts, release, rateOf, prepareAndStart, stopJobs, report, headline, whatIf, progress, finishCheck, isCopy };
})();
