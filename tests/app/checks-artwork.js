// Checks for artwork, logos, flags and signs IN a client's photo (Ben, 2026-12-21): a concert photo
// with an album cover on the big screen matched every website showing that cover (Same 98%, with
// Stolen suggested, on a page older than the photo).
// (Telling the artwork from a real cut-out is checked by tests/align: art-*, art__*-crop.)
const { start } = require('./h.js');
process.env.NP = 200; process.env.NC = 60;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1300);
  await seed(page); await page.reload(); await page.waitForTimeout(1000);
  const j = x => JSON.stringify(x);

  // 1. The verdict, and the picture check through the real worker.
  const v = await page.evaluate(async () => {
    const S = PP_VERDICT.score, l = { pct: 98, inl: 300, tiles: 120, str: 0.95, mid: 0.9, n: 312, cov: 0.1, skew: 0 };
    const W = 1200, H = 800, box = [380, 120, 400, 400];
    let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const shapes = (g, w, h, n, big) => { for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, r = 4 + rnd() * big, hue = rnd() * 360, l = 25 + rnd() * 50, f = g.createLinearGradient(x - r, y - r, x + r, y + r); f.addColorStop(0, `hsl(${hue},65%,${l - 22}%)`); f.addColorStop(1, `hsl(${hue},65%,${l + 22}%)`); g.fillStyle = f; g.beginPath(); g.ellipse(x, y, r, 4 + rnd() * big, rnd() * 3, 0, 7); g.fill(); } };
    const art = new OffscreenCanvas(800, 800); { const g = art.getContext('2d'); g.fillStyle = '#c96'; g.fillRect(0, 0, 800, 800); shapes(g, 800, 800, 350, 45); }
    const A = new OffscreenCanvas(W, H); { const g = A.getContext('2d'); g.fillStyle = '#223'; g.fillRect(0, 0, W, H); shapes(g, W, H, 500, 30);
      // the artwork as a camera sees it: drawn in thin strips that bow by up to 3 pixels
      for (let y = 0; y < 400; y++) g.drawImage(art, 0, y * 2, 800, 2, box[0] + 3 * Math.sin(y / 60), box[1] + y, 400, 1);
    }
    const crop = new OffscreenCanvas(480, 480); crop.getContext('2d').drawImage(A, box[0] - 40, box[1] - 40, 480, 480, 0, 0, 480, 480);
    const w = new Worker('score-worker.js');
    const run = (id, cv) => new Promise(async r => { w.onmessage = e => r(e.data.out); w.postMessage({ type: 'orig', key: 'a', bmp: await createImageBitmap(A) }); w.postMessage({ type: 'check', id, key: 'a', bmp: await createImageBitmap(cv) }); });
    const judge = out => { const f = PP_VERDICT.fields(PP_VERDICT.fromWorker(out), 10); return { v: S(f), art: f.art, inset: f.inset, pct: f.pct, cov: f.cov }; };
    const a = judge(await run(1, art)), c = judge(await run(2, crop)); w.terminate();
    return { plain: S(l), art: S({ ...l, art: 1 }), inset: S({ ...l, inset: 1 }), close: PP_VERDICT.close({ ...l, inset: 1 }), a, c, why: ppMaybeWhy({ match: 'maybe', status: 'new', inset: 1, pct: 98 }), tag: ppRowTags({ inset: 1 }) };
  });
  ok(v.plain === 'same' && v.art === 'no' && v.inset === 'maybe' && !v.close, 'only the artwork in the photo is Different, a doubtful one is at most a Maybe: ' + j([v.plain, v.art, v.inset]));
  ok(v.a.v === 'no' && v.a.art === 1 && v.a.pct < 40, 'the artwork itself is thrown out, and shows how little of the whole photo it is: ' + j(v.a));
  ok(v.c.v === 'same' && !v.c.art && !v.c.inset, 'a real copy cut from the photo to that part is still Same photo: ' + j(v.c));
  ok(/artwork, sign, logo or flag/.test(v.why) && /Artwork or sign/.test(v.tag), 'Why Maybe and the grey tag say so');

  // 2. Pages older than the photo, set aside and suggestions.
  const r = await page.evaluate(async () => {
    const p = (await FC.allCopies())[0].photo, photo = await FC.DB.get('photos', p);
    photo.cam = '2026-12-19'; photo.camTried = 1; await FC.DB.put('photos', photo);
    const mk = (id, extra) => { const u = 'https://example-music.com/' + id; return { id, photo: p, client: photo.client || '', url: u, key: RS_UTIL.key(u), site: 'example-music.com', title: '', thumb: '', img: 'https://example-music.com/wp-content/uploads/2023/03/' + id + '.jpg', from: 'image', engines: ['google'], pct: 98, inl: 300, tiles: 120, str: 0.95, mid: 0.9, match: 'same', cov: 0.1, credit: 'removed', w: 800, h: 450, firstSeen: new Date().toISOString(), lastSeen: new Date().toISOString(), times: 1, by: 'a search', status: 'new', online: 'up' }; };
    const xs = [mk('old'), Object.assign(mk('big'), { cov: 0.9 }), Object.assign(mk('nocov'), { cov: undefined }), Object.assign(mk('back'), { backIn: 1 }), Object.assign(mk('stolen'), { status: 'stolen' }), Object.assign(mk('hand'), { by: 'added by hand' }),
      Object.assign(mk('fresh'), { img: 'https://example-music.com/pic.jpg' }), Object.assign(mk('server'), { img: 'https://example-music.com/pic2.jpg', upl: { ms: Date.UTC(2023, 1, 1) } })];
    for (const c of xs) { c.country = FC.countryOf(c.site); c.use = 'news'; }
    await FC.DB.putMany('copies', xs);
    FCD = null; await loadFC();
    const get = id => FCD.copies.find(c => c.id === id), sug = id => { const s = ppSug(get(id)); return s ? s.v : ''; };
    const out = { sugOlder: sug('big'), sugFresh: sug('fresh'), n: await oldArtSweep(), st: {} };
    for (const c of xs) { const cc = await FC.DB.get('copies', c.id); out.st[c.id] = cc.status + (cc.removedBy ? '/' + cc.removedBy : ''); }
    out.aside = PP_ASIDE.asideOf(await FC.DB.get('copies', 'old'));
    await PP_ASIDE.bringBack(['old']); FCD = null; await loadFC();
    out.again = await oldArtSweep(); out.back = (await FC.DB.get('copies', 'old')).status;
    await FC.checkerRemove('fresh', 9, 1);
    out.artAside = PP_ASIDE.asideOf(await FC.DB.get('copies', 'fresh'));
    return out;
  });
  ok(r.sugOlder === '' && r.sugFresh === 'stolen', 'Stolen is never suggested when their page is older than the photo: ' + j([r.sugOlder, r.sugFresh]));
  ok(r.n === 1 && r.st.old === 'removed/oldart', 'a small part of the photo on a page from years before it is set aside: ' + j(r.st));
  ok(['big', 'nocov', 'back', 'hand', 'fresh', 'server'].every(k => r.st[k] === 'new') && r.st.stolen === 'stolen', 'bigger, unmeasured, brought back, by hand, undated, server-date-only and Stolen copies are left alone');
  ok(r.aside && r.aside.label === 'Artwork older than the photo' && /March 2023|Mar 2023/.test(r.aside.text), 'Set aside says why, with both dates: ' + j(r.aside));
  ok(r.again === 0 && r.back === 'new', 'Bring back sticks');
  ok(r.artAside && /artwork itself/.test(r.artAside.text), 'a copy the photo check throws out says it is only the artwork: ' + j(r.artAside));

  // 3. Copies found before this version: checked once more, only the ones that can be artwork.
  const k = await page.evaluate(async () => {
    const W = 1200, H = 800; let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const shapes = (g, w, h, n, big) => { for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, r = 4 + rnd() * big, hue = rnd() * 360, l = 25 + rnd() * 50, f = g.createLinearGradient(x - r, y - r, x + r, y + r); f.addColorStop(0, `hsl(${hue},65%,${l - 22}%)`); f.addColorStop(1, `hsl(${hue},65%,${l + 22}%)`); g.fillStyle = f; g.beginPath(); g.ellipse(x, y, r, 4 + rnd() * big, rnd() * 3, 0, 7); g.fill(); } };
    const art = new OffscreenCanvas(800, 800); { const g = art.getContext('2d'); g.fillStyle = '#c96'; g.fillRect(0, 0, 800, 800); shapes(g, 800, 800, 350, 45); }
    const A = new OffscreenCanvas(W, H); { const g = A.getContext('2d'); g.fillStyle = '#223'; g.fillRect(0, 0, W, H); shapes(g, W, H, 500, 30); for (let y = 0; y < 400; y++) g.drawImage(art, 0, y * 2, 800, 2, 380 + 3 * Math.sin(y / 60), 120 + y, 400, 1); }
    const crop = new OffscreenCanvas(480, 480); crop.getContext('2d').drawImage(A, 340, 80, 480, 480, 0, 0, 480, 480);
    const jpg = c => c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    const pics = { a1: await jpg(art), a2: await jpg(art), a3: await jpg(crop), a4: await jpg(art) }, ours = await jpg(A);
    for (const c of await FC.allCopies()) if (c.status === 'new') { c.status = 'licensed'; await FC.DB.put('copies', c); }
    const base = await FC.DB.get('copies', 'big');
    for (const id of ['a1', 'a2', 'a3', 'a4']) { const c = Object.assign({}, base, { id, url: 'https://example-music.com/' + id, key: 'example-music.com/' + id, status: 'new', removedBy: '', cov: undefined, img: 'https://example-music.com/' + id + '.jpg', w: 500, h: 500 }); if (id === 'a2') c.cut = { r: 0.2 }; if (id === 'a4') c.cut = { t: 0.25, l: 0.3 }; await FC.DB.put('copies', c); }
    const asked = [], f0 = window.fetch;
    window.fetch = async (u, o) => { const m = /example-music\.com\/(a\d)\.jpg/.exec(String(u && u.url || u)); if (!m) return f0(u, o); asked.push(m[1]); return new Response(pics[m[1]], { headers: { 'content-type': 'image/jpeg' } }); };
    FC.fileFor = async () => ours;
    await FC_PREV.artRecheck(); await FC_PREV.artRecheck(); window.fetch = f0;
    const c = id => FC.DB.get('copies', id), one = await c('a1'), two = await c('a2'), three = await c('a3'), four = await c('a4');
    return { asked: asked.join(), a1: one.status + '/' + one.removedBy + '/' + one.art, a2: two.status, a4: four.status, a3: three.status + '/' + three.match + '/' + (three.cov > 0.2 && three.cov < 0.3) };
  }).catch(e => ({ err: String(e) }));
  ok(k.a1 === 'removed/checker/1' && k.a4 === 'removed' && k.a3 === 'new/same/true', 'a copy found before this version that is only the artwork moves to Set aside, a real cut-out stays: ' + j(k));
  ok(k.a2 === 'new' && k.asked === 'a1,a3,a4', 'each is downloaded once, and one known to show most of the photo not at all: ' + j(k));
  await ctx.close();
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
