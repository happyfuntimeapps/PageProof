// Old Breaking News records (2026-12-30). Ben had the Breaking News search removed; the days it had
// already searched and its client list stay in this browser (meta bnDay:YYYY-MM-DD, bnDays, bnCfg).
// Settings › Backups and team shows one row to save them as spreadsheets. Nothing here searches,
// changes or deletes anything, and the row only shows on a computer that has such records.
const PP_BNREC = (() => {
  const FOUND = { new: 'New Image Found', pool: 'New Image-Pool', rec: 'Recycled Registered', recn: 'Recycled Not Registered' };
  const slash = s => { const [y, m, d] = String(s).split('-'); return m + '/' + d + '/' + y; };
  const stamp = t => t > 1 ? new Date(t).toLocaleString() : '';
  async function info() {
    const c = ((await FC.meta.get('bnCfg')) || {}).clients || {}, days = (await FC.meta.get('bnDays')) || [];
    return { days: [...days].sort(), clients: Object.keys(c).length };
  }
  // One line per article, and one per client with nothing that day. A client Google never got to
  // (robot check) says "Not searched", never "No Image Found".
  function dayRows(d, clients) {
    const out = [], oldRobot = !d.gV && !!(d.robot || d.gTries || d.gGaveUp);   // before 4.133 the days did not keep who was missed
    for (const n of Object.keys(d.clients || {}).sort((a, b) => a.localeCompare(b))) {
      const x = d.clients[n], arts = x.arts || [], no = (clients[n] || {}).portalNo || '';
      const line = (found, o = {}) => out.push([n, no, slash(d.day), found, o.url || '', o.title || '', o.pub || '', (o.pics || []).map(p => p.img).join(' '), (o.pics || []).map(p => p.file).filter(Boolean).join(' '), (o.pics || []).map(p => p.desc).filter(Boolean).join(' | '), o.saved ? 'yes' : '', o.entered ? 'yes' : '']);
      for (const a of arts) {
        const pics = (a.pics || []).filter(p => p.status !== 'no');
        const found = [...new Set(pics.map(p => FOUND[p.status === 'rec' && p.hint && p.hint.reg === false ? 'recn' : p.status] || ''))].filter(Boolean).join('; ');
        line(a.known ? 'Already in the portal' : a.status === 'skip' ? 'Skipped' : found || 'No photo of theirs', { url: a.url, title: a.title, pub: a.pub, pics, saved: a.saved, entered: (d.entered || {})[n + '|' + a.key] });
      }
      for (const u of x.unread || []) line('Check by hand (could not be opened)', u);
      const missed = (x.gMiss || []).length || (oldRobot && !x.google && !arts.length);
      if (missed) line('Not searched');
      else if (!arts.some(a => a.known || (a.status !== 'skip' && (a.pics || []).some(p => p.status !== 'no'))) && !(x.unread || []).length) line('No Image Found', { entered: (d.entered || {})[n + '|none'] });
    }
    return out;
  }
  async function records() {
    const cl = ((await FC.meta.get('bnCfg')) || {}).clients || {};
    // Rows entered in the portal that the page had not picked up yet.
    const late = (await api.storage.local.get('bnFillDone').catch(() => ({}))).bnFillDone || {};
    const rows = [['Client', 'Portal client number', 'Search Date', 'Found', 'Article', 'Headline', 'Published', 'Picture links', 'File names', 'Artwork descriptions', 'Saved', 'Entered in portal']];
    for (const day of (await info()).days) {
      const d = await FC.meta.get('bnDay:' + day); if (!d) continue;
      const entered = { ...(d.entered || {}) };
      for (const [k, v] of Object.entries(late)) { const at = k.indexOf('#'); if (k.slice(0, at) === day) { if (v !== 0) entered[k.slice(at + 1)] = v; else delete entered[k.slice(at + 1)]; } }
      rows.push(...dayRows({ ...d, entered }, cl));
    }
    return rows;
  }
  async function clientList() {
    const cl = ((await FC.meta.get('bnCfg')) || {}).clients || {};
    return [['Client', 'Portal client number', 'Was on', 'News sites', 'Credit wordings', 'Who does it', 'Last photo found (portal export)', 'Newest day entered', 'Check-ins'],
      ...Object.keys(cl).sort((a, b) => a.localeCompare(b)).map(n => { const x = cl[n]; return [n, x.portalNo || '', x.on === false ? 'no' : 'yes', (x.sites || []).join(' '), (x.words || []).join(' | '), x.who || '', x.lastFound || '', x.lastEntered || '', (x.checks || []).map(k => stamp(k.at) + (k.by ? ' ' + k.by : '') + (k.note ? ': ' + k.note : '')).join(' | ')]; })];
  }
  // Spreadsheet programs run cells that start with = + - @ as formulas, so those get a ' first.
  const cell = v => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const csv = rows => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  function save(rows, name) {
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([csv(rows)], { type: 'text/csv' }));
    a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  // The row in Settings › Backups and team ('' when this computer has no such records).
  async function card() {
    const i = await info().catch(() => null);
    if (!i || (!i.days.length && !i.clients)) return '';
    const { group, row } = SX;
    const what = [i.days.length && plural(i.days.length, 'searched day'), i.clients && plural(i.clients, 'client')].filter(Boolean).join(', ');
    return group('Old records', row('info', 'Breaking News records', 'The Breaking News search is gone, but what it found is kept on this computer: ' + what + '. Save it as a spreadsheet any time. Saved photos and proof PDFs are still in Downloads › PageProof › Breaking News.',
      (i.days.length ? '<button class="btn kbtn" data-act="bnrecdays">Save the days</button>' : '') + (i.clients ? '<button class="btn kbtn" data-act="bnrecclients">Save the client list</button>' : ''), { id: 'sxBnRec' }));
  }
  return { info, dayRows, records, clientList, csv, save, card };
})();
ACTS.bnrecdays = async () => { PP_BNREC.save(await PP_BNREC.records(), 'PageProof Breaking News records.csv'); toast('Saved to your Downloads folder.'); };
ACTS.bnrecclients = async () => { PP_BNREC.save(await PP_BNREC.clientList(), 'PageProof Breaking News clients.csv'); toast('Saved to your Downloads folder.'); };
