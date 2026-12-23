// 2026-12-01 (Ben's picks 1, 2, 6): Export all lists (one spreadsheet, List column), Export Stolen
// copies (claim details), and Download list on every Site lists tab gives that tab's own list.
const { start } = require('./h.js');
process.env.NP = 300; process.env.NC = 80;
const { seed } = require('./seed.js');
const fs = require('fs');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const grab = async (page, click) => {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), click()]);
  return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8') };
};
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1500);
  // Some answers and list entries to export.
  const setup = await page.evaluate(async () => {
    FCD = null; await loadFC();
    const nw = FCD.copies.filter(c => c.status === 'new' && !isSoc(c));
    const st = nw.slice(0, 3), lic = nw.slice(3, 4);
    await FC.answer(st.map(c => c.id), 'stolen');
    await FC.answer(lic.map(c => c.id), 'licensed');
    await clSet(st[0].id, { sent: new Date().toISOString(), by: 'Tester' });
    await RS_LISTS.load(); await RS_LISTS.add('hidden', 'hidden-example.com'); await RS_LISTS.add('allowed', 'approved-example.com');
    const cl = (await FC.DB.all('clients'))[0];
    await FC.licenseSite(cl.name, 'one-client-example.com', true);
    RS_REJECT.items.push({ url: 'https://rejected-example.com/p', pic: 'x.jpg', why: '' }); await RS_REJECT.save();
    const all = await FC.allCopies();
    return { stolen: all.filter(c => c.status === 'stolen').length, client: cl.name, sent: st[0].url };
  });
  // 4.115: the file buttons sit in one Files menu on Site lists.
  const filesMenu = async act => { await page.evaluate(() => { const d = document.querySelector('.sxfiles'); if (d) d.open = true; }); await page.click(`.sxfiles [data-act="${act}"]`); };
  // 6. Download list gives each tab's own list.
  await page.goto(url('app.html#hidden')); await page.waitForTimeout(1000);
  const tabs = { hidden: ['hidden-sites.txt', 'hidden-example.com'], allowed: ['allowed-sites.txt', 'approved-example.com'], client: ['approved-for-one-client.txt', 'one-client-example.com | '], rejected: ['rejected-links.txt', 'rejected-example.com'] };
  for (const [t, [name, has]] of Object.entries(tabs)) {
    await page.click(`[data-act="hidtab"][data-v="${t}"]`); await page.waitForTimeout(400);
    const d = await grab(page, () => filesMenu('hidsave'));
    ok(d.name === name && d.text.includes(has), `Download list on the ${t} tab gives ${name} with its own sites (got ${d.name})`);
  }
  // 1. Export all lists.
  const L = await grab(page, () => filesMenu('exportlists'));
  const lines = L.text.replace(/^﻿/, '').trim().split(/\r\n/);
  ok(/^PageProof_all_lists_\d{4}-\d\d-\d\d\.csv$/.test(L.name), 'Export all lists saves PageProof_all_lists_<date>.csv');
  ok(lines[0] === '"List","Site or account","Type","Client","Copies","Added by","First date","Last date"', 'One header row with a List column');
  const of = k => lines.filter(l => l.startsWith('"' + k + '"'));
  ok(of('Hidden').some(l => l.includes('hidden-example.com')), 'Hidden sites are in it');
  ok(of('Approved (every client)').some(l => l.includes('approved-example.com')), 'Approved for every client is in it');
  ok(of('Approved (one client)').some(l => l.includes('one-client-example.com') && l.includes(setup.client)), 'Approved for one client is in it, with the client');
  const stN = of('Stolen').reduce((n, l) => n + Number(l.split('","')[4]), 0);
  ok(of('Stolen').length > 0 && stN === setup.stolen, `Stolen rows count every Stolen copy (${stN} of ${setup.stolen})`);
  ok(of('Licensed').length > 0, 'Licensed sites are in it');
  // 2. Export Stolen copies (All copies › Download › Stolen copies).
  await page.goto(url('app.html#found')); await page.waitForTimeout(2500);
  await page.click('details[data-dd="view"] summary'); await page.waitForTimeout(200);
  const S = await grab(page, () => page.click('[data-act="exportstolen"]'));
  const sl = S.text.replace(/^﻿/, '').trim().split(/\r\n/);
  ok(/^PageProof_stolen_copies_/.test(S.name), 'Export Stolen copies saves PageProof_stolen_copies_<date>.csv');
  ok(sl[0].startsWith('"Client","Photo","Site","Account","Page"') && sl.length - 1 === setup.stolen, `One row per Stolen copy (${sl.length - 1} of ${setup.stolen})`);
  const sentRow = sl.find(l => l.includes(setup.sent));
  ok(sentRow && sentRow.includes('"Sent to legal"') && sentRow.includes('"Tester"'), 'The copy sent to legal says so, with who sent it');
  ok(!sl.slice(1).some(l => l.includes('"Not finished"')), 'No Stolen copy says Not finished (marking Stolen means it went to legal)');
  const dl = await grab(page, async () => { await page.click('details[data-dd="view"] summary'); await page.waitForTimeout(200); await page.click('[data-act="fcsv"]'); });
  ok(dl.name === 'PageProof_copies_found.csv', 'Download › Every copy still gives the full spreadsheet');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
