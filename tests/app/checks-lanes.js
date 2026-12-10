// Keep searching › Now in two boxes (2026-12-10, Ben's picks 1-6): Google Lens and Yandex + Bing
// each show the photo they are searching (or Google's next photo, faded, with a countdown and its
// last result while it waits), their own Skip for now, a countdown bar and their own Up next.
// The search window reports each lane (fcStatus.lanes); an older window without lanes still works.
process.env.NP = process.env.NP || '200'; process.env.NC = process.env.NC || '20';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 2292, height: 1197 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);
  const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const ids = await page.evaluate(async px => {
    FC.resetQueue(); await FC.buildQueue();
    const [a, b] = await FC.next(2);
    const now = Date.now();
    await FC.setKeep({ on: true, pace: 'Steady', hours: 'all' });
    await api.storage.local.set({ ppTheme: 'dark',
      fcLastLane: { g: { at: now - 4 * 60000, name: 'last-google.jpg', fresh: 0, links: 0 } },
      fcStatus: { state: 'running', text: 'Searching one photo.', beat: now + 600000, jobs: 1,
        current: { id: b.id, name: b.name, client: b.client, sub: b.client + ' · quick look on Yandex, Bing', thumb: px },
        lanes: { g: { cur: null, at: now + 3 * 60000, gap: 5 * 60000 }, f: { cur: { id: b.id, name: b.name, client: b.client, sub: '', thumb: px }, at: now + 20000, gap: 30000, withG: false } } } });
    return { a: a.id, b: b.id, bName: b.name, bClient: b.client };
  }, px);
  await page.goto(url('app.html#keep')); await page.waitForSelector('#keepNow .klane2 .knr', { timeout: 30000 }); await page.waitForTimeout(600);
  const look = () => page.evaluate(() => {
    const t = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
    const lane = id => { const l = document.querySelector(`#keepNow .klane2[data-lane="${id}"]`); return l && { text: t(l), head: t(l.querySelector('.klh')), name: t(l.querySelector('.klnow h2')), wait: !!l.querySelector('.klnow.wait'), skip: l.querySelector('[data-act="keepskip"]') ? l.querySelector('[data-act="keepskip"]').dataset.v : '', next: l.querySelectorAll('.knr').length, bar: !!l.querySelector('.kwait i'), pace: t(l.querySelector('.klpace')) }; };
    const card = document.querySelector('#keepNow'), sites = document.querySelector('#keepSites');
    return { g: lane('g'), f: lane('f'), foot: t(document.querySelector('#keepNow .klfoot')), h: Math.round(card.getBoundingClientRect().height), sh: sites ? Math.round(sites.getBoundingClientRect().height) : 0, over: [...card.querySelectorAll('.klane2, .klane2 *')].filter(l => l.scrollWidth > l.clientWidth + 1 && !/^(B|H2|SPAN)$/.test(l.tagName)).map(l => l.className || l.tagName).join() };
  });
  let n = await look();
  if (process.env.SHOT) { await page.waitForTimeout(2500); await page.screenshot({ path: process.env.SHOT }); }
  ok(n.g && n.f, 'Two boxes: Google Lens and Yandex + Bing');
  ok(/Google Lens/.test(n.g.head) && /Next search in about 3 min/.test(n.g.head), 'Google box waits with a countdown (' + n.g.head + ')');
  ok(n.g.wait && n.g.name && n.g.name !== ids.bName && /Next on Google Lens/.test(n.g.text), 'Google box shows its next photo, faded (' + n.g.name + ')');
  ok(/Last: last-google\.jpg.*nothing found/.test(n.g.pace), 'Google box says what its last search found (' + n.g.pace + ')');
  ok(/Yandex \+ Bing/.test(n.f.head) && /Searching now/.test(n.f.head) && n.f.name === ids.bName && n.f.text.includes(ids.bClient), 'Yandex + Bing box shows the photo it is searching and its client');
  ok(/1 photo every 30 s · next one in about 20 s/.test(n.f.pace) && n.f.bar, 'Yandex + Bing box has its countdown and bar (' + n.f.pace + ')');
  ok(n.f.skip === ids.b && n.g.skip && n.g.skip !== ids.b, 'Each box has its own Skip for now');
  ok(n.g.next >= 1 && n.g.next <= 3 && n.f.next >= 1 && n.f.next <= 3, 'Each box has its own Up next, 3 at most (' + n.g.next + ', ' + n.f.next + ')');
  ok(/photos a day on Google/.test(n.foot), 'One quiet line at the bottom for the pace (' + n.foot + ')');
  ok(!n.over && n.h <= n.sh + 2, 'The card fits beside Search sites and nothing spills out (' + n.h + ' / ' + n.sh + ' ' + n.over + ')');
  // Skip on the Yandex + Bing photo leaves that photo out; the Google lane is untouched.
  await page.click('#keepNow .klane2[data-lane="f"] [data-act="keepskip"]'); await page.waitForTimeout(600);
  const sk = await page.evaluate(async () => (await api.storage.local.get('fcSkipLater')).fcSkipLater || {});
  ok(sk[ids.b] > Date.now() && !sk[ids.a], 'Skip for now in the Yandex + Bing box skips only that photo');
  // An older search window (no lanes) still puts its photo in the right box.
  const old = await page.evaluate(() => {
    const L1 = keepLanes({ current: { id: 'a', name: 'a.jpg', sub: 'C · on Google, Yandex, Bing' } });
    const L2 = keepLanes({ current: { id: 'b', name: 'b.jpg', sub: 'C · quick look on Yandex, Bing' } });
    return { g1: L1.g.cur && L1.g.cur.id, f1: L1.f.cur && L1.f.cur.id, w1: L1.f.withG, g2: L2.g.cur, f2: L2.f.cur && L2.f.cur.id };
  });
  ok(old.g1 === 'a' && old.f1 === 'a' && old.w1 && !old.g2 && old.f2 === 'b', 'Without lanes: a photo on all three sites shows in both boxes, a quick look only on the right');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
