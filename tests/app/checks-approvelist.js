const { start } = require('./h.js');
process.env.NP = 600; process.env.NC = 400;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
// 2026-12-16 Ben: approving a site (for one client or every client) left that site's other
// copies on the list until the page was opened again. They must leave the list at once.
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1500);
  // Two sites, each with 6 New copies of one client's photos (and 2 of another client's).
  const made = await page.evaluate(async () => {
    const all = await FC.allCopies();
    const photos = await FC.DB.all('photos');
    const byClient = {}; for (const p of photos) if (p.client) (byClient[p.client] = byClient[p.client] || []).push(p);
    const [a, b] = Object.keys(byClient);
    const tpl = all.find(c => c.status === 'new' && (c.verdict === 'same' || c.pct >= 80) && !/instagram|facebook|tiktok|x\.com|threads/.test(c.site));
    const out = [];
    for (const site of ['approve-one.com', 'approve-every.com', 'approve-one2.com', 'approve-every2.com']) {
      const ps = [...byClient[a].slice(0, 6), ...byClient[b].slice(0, 2)];
      for (const [i, p] of ps.entries()) {
        const key = site + '/story' + i;
        await FC.DB.put('copies', { ...tpl, id: p.id + '|' + key, key, url: 'https://' + site + '/story' + i, site, photo: p.id, client: p.client, status: 'new', found: new Date().toISOString() });
      }
      out.push(site);
    }
    // An Instagram account with 6 posts of client A's photos and 2 of client B's (twice).
    for (const h of ['approveme1', 'approveme2']) {
      const ps = [...byClient[a].slice(6, 12), ...byClient[b].slice(2, 4)];
      for (const [i, p] of ps.entries()) {
        const key = 'instagram.com/p/' + h + i;
        await FC.DB.put('copies', { ...tpl, id: p.id + '|' + key, key, url: 'https://www.instagram.com/p/' + h + i + '/', site: 'instagram.com', photo: p.id, client: p.client, status: 'new', found: new Date().toISOString(), acct: { key: 'instagram.com/' + h, handle: '@' + h, platform: 'instagram', plat: 'instagram', url: 'https://www.instagram.com/' + h + '/', from: 'link', sure: 'sure' } });
      }
    }
    return { a, b };
  });
  let round = 0;
  for (const [v, how] of [['client', 'panel'], ['all', 'panel'], ['client', 'menu'], ['all', 'menu'], ['client', 'account'], ['all', 'account']]) {
    await page.goto(url('app.html#found')); await page.waitForTimeout(1500);
    await page.click('[data-act="ffilter"][data-v="New"]').catch(() => {}); await page.waitForTimeout(600);
    const r = await page.evaluate(async ([v, how, round]) => {
      const acc = how === 'account' ? 'instagram.com/approveme' + (v === 'client' ? 1 : 2) : '';
      state.hideTags = { web: [], social: [] }; state.fq = acc ? acc.split('/')[1] : (v === 'client' ? 'approve-one' : 'approve-every') + (round > 1 ? '2' : ''); if (acc) state.fTab = 'social'; await render(true); await new Promise(r => setTimeout(r, 800));
      const rows = () => [...document.querySelectorAll('.frow[data-act="openrow"]')].map(r => r.dataset.v);
      const byId = new Map(FCD.copies.map(c => [c.id, c]));
      const shown = FCD.copies.filter(c => visible(c) && passMain(c) && passStatus(c)).map(c => c.id);
      // the site with the most rows showing
      const cnt = {}; for (const id of shown) { const c = byId.get(id); if (!c || c.status !== 'new') continue; const k = (acc && c.acct ? c.acct.key : FC.baseOf(c.site)) + '|' + (v === 'client' ? c.clientName : ''); cnt[k] = (cnt[k] || 0) + 1; }
      const base = acc || (v === 'client' ? 'approve-one' : 'approve-every') + (round > 1 ? '2' : '') + '.com';
      const cl = v === 'client' ? (Object.keys(cnt).find(k => k.startsWith(base + '|') && cnt[k] >= 6) || '|').split('|')[1] : '';
      const mine = shown.filter(id => { const c = byId.get(id); return c && c.status === 'new' && (acc ? c.acct && c.acct.key === acc : FC.baseOf(c.site) === base) && (!cl || c.clientName === cl); });
      const row = document.querySelector(`.frow[data-v="${CSS.escape(mine[0])}"] .l1 b`) || [...document.querySelectorAll('.frow[data-act="openrow"]')].find(r => mine.includes(r.dataset.v))?.querySelector('.l1 b');
      if (!row) return { base, n: mine.length, norow: true, left: [-1], rows: rows().length, txt: location.hash + ' ' + document.getElementById('view').textContent.replace(/\s+/g, ' ').slice(0, 400) };
      if (how === 'account') {
        row.click(); await new Promise(r => setTimeout(r, 600));
        ACTS.approveacct(v);
      } else if (how === 'panel') {
        row.click();
        await new Promise(r => setTimeout(r, 600));
        ACTS.openok(); await new Promise(r => setTimeout(r, 200));
        document.querySelector(`[data-act="approvesite"][data-v="${v}"]`).click();
      } else {
        const fr = row.closest('.frow');
        const mb = fr.querySelector('[data-act="rowmenu"], [data-act="stripok"]');
        mb.click(); await new Promise(r => setTimeout(r, 300));
        document.querySelector(`[data-act="mdo"][data-v^="${v === 'client' ? 'okclient' : 'okall'}|"]`).click();
      }
      const t = []; for (const ms of [300, 1200, 2500]) { await new Promise(r => setTimeout(r, ms)); t.push(rows().filter(id => mine.includes(id)).length); }
      return { base, n: mine.length, left: t, db: (await FC.allCopies()).filter(c => mine.includes(c.id) && c.status !== 'licensed').length };
    }, [v, how, round++]);
    console.log(v, how, JSON.stringify(r));
    ok(r.n > 1 && r.db === 0 && r.left[0] === 0 && r.left.at(-1) === 0, 'Approve ' + v + ' from the ' + how + ': every New copy there leaves the list at once and stays off');
  }
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
