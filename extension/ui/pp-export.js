// Exports for your records (2026-12-01, Ben's picks 1 and 2).
//   Export all lists: one spreadsheet (CSV) with a "List" column, one row per site or account:
//     Hidden, Approved (every client), Approved (one client), Stolen, Licensed, Stolen before.
//     Stolen and Licensed come from the copies you answered, grouped per site (per account on
//     social media), with how many copies and which clients.
//   Export Stolen copies: one row per copy marked Stolen, with its claim details (sent to legal,
//     case number, evidence report).
// Both only read. Nothing is changed, and the file goes to your Downloads folder.
const PP_EXPORT = (() => {
  // Spreadsheet programs run cells that start with = + - @ as formulas, so those get a ' first.
  const q = v => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const csv = (head, rows) => '﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
  const day = t => { if (!t) return ''; if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; const d = new Date(t); return isNaN(d) ? String(t).slice(0, 10) : d.toLocaleDateString('en-CA'); };
  const today = () => RS_UTIL.today();   // the day here, not in UTC (an evening export was named for tomorrow)
  function save(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const soc = c => c.use === 'social';
  const typeOf = s => ({ 'Whole site': 'Website', 'Sub-site': 'Website (sub-site)', 'Account or part': 'Account or part of a site', Ending: 'Ending (like .gov)' })[kindOf(s)] || 'Website';

  const LISTS_HEAD = ['List', 'Site or account', 'Type', 'Client', 'Copies', 'Added by', 'First date', 'Last date'];
  async function listRows() {
    await RS_LISTS.load();
    try { await RS_STOLEN.load(); } catch (e) { /* the browser's copy */ }
    if (typeof teamWhoLoad === 'function') await teamWhoLoad().catch(() => {});
    const imports = await RS_IMPORTS.all().catch(() => []);
    const fromFile = { hidden: new Map(), allowed: new Map(), stolen: new Map() };
    for (const e of imports) if (e.op === 'add' && !e.undone && fromFile[e.kind]) for (const x of e.sites) fromFile[e.kind].set(x, e.at);
    const who = (kind, h) => {
      const w = typeof TEAM_WHO !== 'undefined' && TEAM_WHO && kind !== 'stolen' ? TEAM_WHO[h] : null;
      if (w) return ['Team: ' + w[0], w[1] || ''];
      if (fromFile[kind].has(h)) return ['From a file', day(fromFile[kind].get(h))];
      return ['You', ''];
    };
    const out = [];
    for (const h of RS_LISTS.hidden) { const [by, d] = who('hidden', h); out.push(['Hidden', h, typeOf(h), '', '', by, d, '']); }
    for (const h of RS_LISTS.allowed) { const [by, d] = who('allowed', h); out.push(['Approved (every client)', h, typeOf(h), '', '', by, d, '']); }
    for (const c of await FC.DB.all('clients')) for (const x of c.licensed || []) out.push(['Approved (one client)', x, typeOf(x), c.name, '', '', '', '']);
    // Stolen and Licensed: per site, or per account on social media.
    await loadFC();
    for (const [status, label] of [['stolen', 'Stolen'], ['licensed', 'Licensed']]) {
      const g = new Map();
      for (const c of FCD.copies) {
        if (c.status !== status) continue;
        const acct = soc(c) && c.acct;
        const k = acct ? 'a:' + acct.key : 's:' + c.site;
        if (!g.has(k)) g.set(k, { name: acct ? (acct.url || c.site + '/' + acct.handle) : c.site, type: acct ? 'Social account' : soc(c) ? 'Social media (account not known)' : 'Website', clients: new Set(), n: 0, first: '', last: '' });
        const e = g.get(k), d = day(c.answered || c.firstSeen);
        e.n++; if (c.clientName) e.clients.add(c.clientName);
        if (d && (!e.first || d < e.first)) e.first = d;
        if (d && (!e.last || d > e.last)) e.last = d;
      }
      for (const e of [...g.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)))
        out.push([label, e.name, e.type, [...e.clients].sort().join('; '), e.n, '', e.first, e.last]);
    }
    for (const h of RS_STOLEN.items) { const [by, d] = who('stolen', h); out.push(['Stolen before (link)', h, 'Page', '', '', by, d, '']); }
    return out;
  }
  async function allLists() {
    const rows = await listRows();
    save('PageProof_all_lists_' + today() + '.csv', csv(LISTS_HEAD, rows));
    return rows.length;
  }

  const STOLEN_HEAD = ['Client', 'Photo', 'Site', 'Account', 'Page', 'Post link', 'Lines up %', 'First seen', 'Marked Stolen', 'Claim', 'Sent to legal', 'Sent by', 'Case number', 'Evidence report made', 'Times seen'];
  async function stolenRows() {
    await loadFC();
    if (typeof claimsReady !== 'undefined') await claimsReady;
    const claims = (await FC.meta.get('claims')) || {};
    // The newest evidence report for each page: its case number and date.
    const reps = ((await api.storage.local.get('fcReports')).fcReports || []).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const rep = new Map();
    for (const r of reps) if (r.url) rep.set(FC.pageKey(r.url), r);
    return FCD.copies.filter(c => c.status === 'stolen')
      .sort((a, b) => String(b.answered || '').localeCompare(String(a.answered || '')))
      .map(c => {
        const cl = claims[c.id] || {};
        const r = [c.url, ...(c.alts || [])].map(u => rep.get(FC.pageKey(u))).find(Boolean);
        const claim = cl.closed ? 'Closed (not viable)' : 'Sent to legal';   // 2026-12-16 (Ben): marking Stolen means it went to legal
        return [c.clientName, c.photoName, c.site, soc(c) && c.acct ? c.acct.handle : '', c.url, (c.rp && c.rp.post) || '', c.pct == null ? '' : c.pct,
          day(c.firstSeen), day(c.answered), claim, cl.closed ? '' : day(cl.sent || c.answered), cl.by || '', (r && r.caseNo) || '', r ? day(r.at) : '', c.times || 1];
      });
  }
  async function stolenCopies() {
    const rows = await stolenRows();
    save('PageProof_stolen_copies_' + today() + '.csv', csv(STOLEN_HEAD, rows));
    return rows.length;
  }
  return { allLists, stolenCopies, listRows, stolenRows, LISTS_HEAD, STOLEN_HEAD };
})();

Object.assign(ACTS, {
  exportlists: async () => { const n = await PP_EXPORT.allLists(); toast(n.toLocaleString() + ' rows saved to your Downloads folder as a spreadsheet file.'); },
  exportstolen: async () => { const n = await PP_EXPORT.stolenCopies(); toast(n ? n.toLocaleString() + ' Stolen ' + (n === 1 ? 'copy' : 'copies') + ' saved to your Downloads folder as a spreadsheet file.' : 'No copies are marked Stolen yet. An empty spreadsheet was saved.'); },
});
