// Photos that only look alike (Ben, 2026-12-23: manta rays, a library and the Sun counted as one photo).
// 1 The small look alone never makes a double: the real photo check must say Same photo. Old doubles go
//   back in line, true doubles are found again from the previews on this computer.
// 2 Credit search and Watching: a page with a look-alike picture adds nothing, a real copy is still found.
// 3 A big library stays quick.
const http = require('http');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);

  // Pretend photos: other shapes every time, all lit in the middle and dark at both sides.
  const pics = await page.evaluate(async () => {
    const lit = (seed, w = 1200, h = 800) => {
      let s = seed * 7919 + 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#777'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) { const v = 90 + rnd() * 70 | 0; g.fillStyle = `rgb(${v},${v + rnd() * 30 | 0},${v})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 5 + rnd() * 26, 5 + rnd() * 26, rnd() * 3, 0, 7); g.fill(); }
      const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, 'rgba(0,0,0,1)'); l.addColorStop(0.5, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = l; g.fillRect(0, 0, w, h);
      return c;
    };
    const data = async (c, w, q) => { const o = new OffscreenCanvas(w, Math.round(c.height * w / c.width)); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); const b = await o.convertToBlob({ type: 'image/jpeg', quality: q }); return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); };
    const root = await navigator.storage.getDirectory(), dir = await root.getDirectoryHandle('Photos', { create: true });
    await RS_DB.put('handles', 'fcRoot', dir);
    await RS_DB.put('handles', 'docs', await root.getDirectoryHandle('PageProof', { create: true }));
    const cl = 'Reef Studio', cd = await (await dir.getDirectoryHandle(cl, { create: true })).getDirectoryHandle('Registered images', { create: true });
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'G:\\Photos', done: true } });
    await FC.DB.put('clients', { name: cl, folder: cl, rel: cl + '/Registered images', baseName: 'Registered images', pick: cl, searching: true, photos: 4, licensed: [] });
    const A = lit(1), B = lit(2), C = lit(3), out = {}, looks = {};
    const list = [['manta', A, 1200, 0.92], ['library', B, 1200, 0.92], ['sun', C, 1200, 0.92], ['manta-small', A, 900, 0.75]];
    for (const [i, [n, c, w, q]] of list.entries()) {
      const full = await data(c, w, q), blob = await (await fetch(full)).blob(), name = n + '.jpg', rel = cl + '/Registered images/' + name;
      const h = await cd.getFileHandle(name, { create: true }), wr = await h.createWritable(); await wr.write(blob); await wr.close();
      const p = { id: 'd:' + rel, client: cl, rel, name, folder: cl + '/Registered images', order: i, w, h: Math.round(w * 2 / 3), hash: 'h' + n, look: await FC.lookHash(blob), lookV: 2, searches: 0, flag: '', doubleOf: i ? 'd:' + cl + '/Registered images/manta.jpg' : null };
      looks[n] = p.look; await FC.setThumb('photos', p, await data(c, 240, 0.8));
    }
    for (const n in looks) out[n] = FC.hamming(looks.manta, looks[n]);
    return { far: out, theirs: await data(lit(4), 800, 0.85), copy: await data(A, 800, 0.8) };
  });
  ok(Object.values(pics.far).every(d => d <= 5), 'the pretend photos all have nearly the same small look (' + JSON.stringify(pics.far) + ')');

  // ---- 1
  const get = () => page.evaluate(async () => { const cl = await FC.DB.get('clients', 'Reef Studio'); return Object.fromEntries((await FC.DB.all('photos')).map(p => [p.name.replace('.jpg', ''), [p.doubleOf ? p.doubleOf.split('/').pop() : '', !p.doubleOf && FC.plan(p, cl).due]])); });
  await page.evaluate(() => FC.findDoubles());
  const a = await get();
  ok(Object.values(a).every(x => !x[0] && x[1]), 'old doubles made by the look alone are all back in line (' + JSON.stringify(a) + ')');
  const run = await page.evaluate(async () => { const o = []; for (let i = 0; i < 12; i++) { const r = await FC.doublesStep(PP_WATCH.matchPics, 6); o.push(r); if (!r.left) break; } return o; });
  const b = await get();
  ok(b['manta-small'][0] === 'manta.jpg', 'the real double is found again by the photo check (' + JSON.stringify(run) + ')');
  ok(!b.library[0] && !b.sun[0] && b.library[1] && b.sun[1], 'the library and the Sun stay their own photos, in line to be searched (' + JSON.stringify(b) + ')');
  await page.evaluate(() => FC.findDoubles());
  const c = [JSON.stringify(await get()) === JSON.stringify(b), await page.evaluate(async () => ((await FC.meta.get('dblPend')) || []).length)];
  ok(c[0] && c[1] === 0, 'the answers are kept: nothing is checked twice (' + c + ')');

  // The Keep searching tab does all of it by itself: old doubles back in line once, then the checks.
  await page.evaluate(async () => { const ps = await FC.DB.all('photos'), id = n => ps.find(p => p.name === n + '.jpg'); for (const p of ps) { delete p.dblOk; delete p.dblNo; p.doubleOf = p.name === 'manta.jpg' ? null : id('manta').id; } await FC.DB.putMany('photos', ps); });
  const kp = await ctx.newPage(); await kp.addInitScript(() => { window.close = () => {}; }); await kp.goto(url('runner.html')); await kp.waitForTimeout(1500);
  const tick = await kp.evaluate(async () => { const o = []; for (let i = 0; i < 6; i++) { while (S.dblBusy) await new Promise(r => setTimeout(r, 50)); S.dblNext = 0; await dblTick(); o.push(((await FC.meta.get('dblPend')) || []).length); } return { o, once: !!(await FC.meta.get('dblCheck')), rest: S.dblNext - Date.now() > 3000000 }; });
  await kp.close();
  const k = await get();
  ok(tick.once && tick.rest && JSON.stringify(k) === JSON.stringify(b), 'the Keep searching tab puts old doubles back and checks them by itself, then rests an hour (' + JSON.stringify(tick) + ')');

  // ---- 2
  const bin = d => Buffer.from(d.split(',')[1], 'base64');
  let base = '';
  const srv = http.createServer((q, s) => {
    const u = q.url.split('?')[0], html = t => { s.writeHead(200, { 'content-type': 'text/html' }); s.end('<html><head><title>x</title>' + t + '</html>'); };
    if (u === '/alike.jpg' || u === '/copy.jpg') { s.writeHead(200, { 'content-type': 'image/jpeg' }); return s.end(bin(u === '/copy.jpg' ? pics.copy : pics.theirs)); }
    if (u === '/feed.xml') { s.writeHead(200, { 'content-type': 'application/rss+xml' }); return s.end(`<?xml version="1.0"?><rss><channel>${['alike', 'copy'].map(n => `<item><title>${n}</title><link>${base}/post-${n}</link><pubDate>${new Date().toUTCString()}</pubDate></item>`).join('')}</channel></rss>`); }
    const m = /\/(post|credit)-(alike|copy)/.exec(u);
    if (m) return html(`<meta property="og:image" content="${base}/${m[2]}.jpg"></head><body><p>Photo: Reef Studio</p><img src="${base}/${m[2]}.jpg" width="800" height="533"></body>`);
    html(`<link rel="alternate" type="application/rss+xml" href="${base}/feed.xml"></head><body>home</body>`);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port;
  const w = await page.evaluate(async base => {
    globalThis.PP_WATCH_HOME = () => base; PP_WATCH.dropLooks();
    await PP_WATCH.watchAdd('reef-news-example.com');
    for (let i = 0; i < 4; i++) await PP_WATCH.watchStep({ fast: true });
    const short = c => c.url.replace(base, '') + ' ' + c.photo.split('/').pop() + ' ' + c.match + ' ' + (c.full || 0);
    const watch = (await FC.allCopies()).filter(c => c.via === 'watch').map(short);
    const s = await PP_WATCH.creditState(); s.queue = ['alike', 'copy'].map(n => ({ url: base + '/credit-' + n, title: n, client: 'Reef Studio', words: 'x' })); await FC.meta.set('creditState', s);
    for (let i = 0; i < 2; i++) await PP_WATCH.creditStep({ force: true });
    const credit = (await FC.allCopies()).filter(c => c.via === 'credit').map(short);
    await PP_STATS.flush();
    // Drive away: the page waits for one more try, and nothing is added on the look alone.
    const was = FC.fileFor; FC.fileFor = async () => { throw new Error('offline'); };
    const s2 = await PP_WATCH.creditState(); s2.queue = [{ url: base + '/credit-copy?2', title: 'c', client: 'Reef Studio', words: 'x' }]; await FC.meta.set('creditState', s2);
    await PP_WATCH.creditStep({ force: true });
    const q = (await PP_WATCH.creditState()).queue.map(x => x.again);
    FC.fileFor = was; await PP_WATCH.creditStep({ force: true });
    return { watch, credit, q, left: (await PP_WATCH.creditState()).queue.length, n: (await FC.allCopies()).filter(c => c.via === 'credit').length };
  }, base);
  ok(w.watch.length === 1 && /^\/post-copy manta(-small)?\.jpg same 1$/.test(w.watch[0]), 'Watching: only the real copy is added, with the photo check\'s answer (' + w.watch + ')');
  ok(w.credit.length === 1 && /^\/credit-copy manta(-small)?\.jpg same 1$/.test(w.credit[0]), 'Credit search: the same (' + w.credit + ')');
  ok(w.q.length === 1 && w.q[0] === 1 && w.left === 0, 'with Google Drive away the page is tried once more later (' + JSON.stringify(w) + ')');

  // ---- 3
  const big = await page.evaluate(async () => {
    const N = 40000; let part = [];
    for (let i = 0; i < N; i++) {
      const cl = i < 12000 ? 'Big One' : 'Client ' + (i % 60), r = () => (Math.random() * 4294967296 >>> 0).toString(16).padStart(8, '0');
      part.push({ id: 'd:' + cl + '/' + i + '.jpg', client: cl, rel: cl + '/' + i + '.jpg', name: i + '.jpg', order: i, w: 3000, h: 2000, hash: 'x' + i, look: r() + r(), lookV: 2 });
      if (part.length === 5000) { await FC.DB.putMany('photos', part); part = []; }
    }
    let gap = 0, at = performance.now(), on = true; (function f() { const n = performance.now(); gap = Math.max(gap, n - at); at = n; if (on) setTimeout(f, 0); })();
    const t0 = performance.now(); await FC.findDoubles(); const ms = performance.now() - t0; on = false;
    return { ms: Math.round(ms), gap: Math.round(gap) };
  });
  ok(big.ms < 15000, '40,000 fingerprinted photos, 12,000 of one client, are gone through in ' + big.ms + ' ms (longest pause for a click ' + big.gap + ' ms)');
  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(1); });
