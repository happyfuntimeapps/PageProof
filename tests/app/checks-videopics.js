// Video search, part 2 (Ben's picks 10, 11, 12 and 14, 2026-12-30): a video added by its link or by
// dropping the file in, its best stills ticked, a picture search with them, and the pages it finds in
// Results with both pictures side by side. Made-up pictures and names only, on a local server.
const http = require('http');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const DAY10 = new Date(Date.now() - 10 * 864e5).toISOString();
const doc = (t, b) => `<html><head><title>${t}</title><meta property="article:published_time" content="${DAY10}"></head><body>${b}<p>${'Rain fell over the bay all night. '.repeat(20)}</p></body></html>`;
(async () => {
  const PIC = {}; let page404 = false;
  const srv = http.createServer((q, s) => {
    const P = new URL(q.url, 'http://x').pathname, send = (c, b, t = 'text/html') => { s.writeHead(c, { 'content-type': t }); s.end(b); };
    if (PIC[P]) return send(200, PIC[P], 'image/jpeg');
    if (P === '/silent') return send(page404 ? 404 : 200, doc('Storm clip of the day', '<p>Wow.</p>'));
    if (P === '/credit') return send(200, doc('Five clips', '<p>Video by Dana Skyline.</p>'));
    if (P === '/post') return send(200, '<html><head><title>x</title><meta property="og:title" content="Hail night"><meta property="og:image" content="/yt/abcdefghijk/maxresdefault.jpg"></head><body></body></html>');
    send(404, 'no');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const { ctx, url } = await start();
  await ctx.addInitScript(b => { globalThis.PP_CLIPS_YT = b + '/yt/'; }, base);
  const page = await ctx.newPage(); await page.setViewportSize({ width: 1700, height: 950 });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url('app.html#video')); await page.waitForSelector('#vsEmpty');
  const id = await page.evaluate(async () => { const c = await PP_VIDEO.add('Skyline Storm'); await PP_VIDEO.edit(c.id, x => { x.names.push('Dana Skyline'); x.acc.ig.push({ h: 'skyline.storm', url: 'https://www.instagram.com/skyline.storm/' }); x.acc.x.push({ h: 'skystorm', url: 'https://x.com/skystorm' }); x.ok.push('partner.example'); }); return c.id; });

  // ---- which post a link is
  const L = await page.evaluate(() => ['https://youtu.be/abcdefghijk?t=3', 'https://www.youtube.com/shorts/abcdefghijk', 'https://www.instagram.com/skyline.storm/reel/AbC-12/?igsh=1', 'https://www.tiktok.com/@a.b/video/7300000000000000001?x=1', 'https://twitter.com/skystorm/status/12345/video/1', 'https://www.facebook.com/somepage/videos/some-title/1234567890/', 'https://m.facebook.com/watch/?v=1234567890', 'https://vm.tiktok.com/ZM123/', 'https://www.instagram.com/skyline.storm/', 'https://news.example/a', 'hello'].map(u => { const p = PP_CLIPS.postOf(u); return p ? p.net + ':' + p.post : '-'; }).join(' '));
  ok(L === 'yt:abcdefghijk yt:abcdefghijk ig:AbC-12 tt:7300000000000000001 x:12345 fb:1234567890 fb:1234567890 tt: - - -', 'links to one post are recognised on all five networks, profiles and other sites are not: ' + L);

  // ---- 11 the best stills
  const made = await page.evaluate(async () => {
    const draw = (kind, seed) => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d'); let r = seed * 7919; const n = () => (r = (r * 16807) % 2147483647) / 2147483647;
      x.fillStyle = kind === 'dark' ? '#050505' : `hsl(${200 + seed * 20},40%,45%)`; x.fillRect(0, 0, 640, 360); if (kind === 'dark') return c;
      if (kind === 'face') { x.fillStyle = '#d9a07c'; x.beginPath(); x.ellipse(320, 190, 190, 175, 0, 0, 7); x.fill(); x.fillStyle = '#333'; for (const q of [250, 390]) x.fillRect(q - 18, 150, 36, 14); return c; }
      for (let i = 0; i < 160; i++) { x.fillStyle = `hsl(${n() * 360},50%,${20 + n() * 60}%)`; x.fillRect(n() * 640, n() * 360, 20 + n() * 90, 10 + n() * 60); }
      if (kind === 'blur') { const b = document.createElement('canvas'); b.width = 640; b.height = 360; const y = b.getContext('2d'); y.filter = 'blur(14px)'; y.drawImage(c, 0, 0); return b; }
      return c; };
    window.__draw = draw;
    const mk = async (k, s, t) => ({ t, name: k + s, ...(await PP_CLIPS.still(draw(k, s), 640, 360)) });
    const l = [await mk('dark', 1, 0), await mk('scene', 1, 2), await mk('scene', 1, 3), await mk('blur', 2, 5), await mk('face', 3, 7), await mk('scene', 4, 9)];
    const o = PP_CLIPS.choose(l, 12);
    const bar = document.createElement('canvas'); bar.width = 1280; bar.height = 720; const y = bar.getContext('2d'); y.fillRect(0, 0, 1280, 720); y.drawImage(draw('scene', 5), 437, 0, 406, 720); const st = await PP_CLIPS.still(bar, 1280, 720);
    const jpg = async c => { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); return [...new Uint8Array(await b.arrayBuffer())]; };
    return { on: o.filter(x => x.on).map(x => x.name).join(), why: l.map(x => x.name + ':' + x.why).join(), all: o.map(x => x.name).join(), bar: st.w / st.h, jpgs: [await jpg(draw('scene', 1)), await jpg(draw('scene', 4)), await jpg(draw('scene', 6))] };
  });
  ok(made.on === 'scene1,scene4' && /dark1:dark/.test(made.why) && /blur2:blurry/.test(made.why) && /face3:face/.test(made.why), 'two clear stills from different moments are ticked; dark, blurry and a person talking are not: ' + made.on + ' | ' + made.why);
  ok(!/dark/.test(made.all) && (made.all.match(/scene1/g) || []).length === 1, 'a repeat of the same moment is not offered twice: ' + made.all);
  ok(Math.abs(made.bar - 406 / 720) < 0.05, 'black bars beside an upright video are cut off');

  // ---- 10 a video by its link
  PIC['/yt/abcdefghijk/maxresdefault.jpg'] = Buffer.from(made.jpgs[0]); PIC['/yt/abcdefghijk/maxres1.jpg'] = Buffer.from(made.jpgs[0]); PIC['/yt/abcdefghijk/hq2.jpg'] = Buffer.from(made.jpgs[1]);
  await page.goto(url('app.html#video?tab=videos')); await page.waitForSelector('#vsVUrl');
  await page.fill('#vsVUrl', 'https://news.example/a'); await page.click('[data-act="vsvadd"]'); await page.waitForTimeout(500);
  ok(/not a link to one video/.test(await page.evaluate(() => document.getElementById('vsVSay').innerText)), 'a link to something else is explained');
  await page.fill('#vsVUrl', 'https://youtu.be/abcdefghijk'); await page.press('#vsVUrl', 'Enter'); await page.waitForSelector('.vs-vid');
  let u = await page.evaluate(async id => { const v = (await PP_CLIPS.list(id))[0]; return { s: v.stills.map(s => s.s + ':' + s.on).join(), n: document.querySelectorAll('.vs-still').length, blue: document.querySelectorAll('.vs .btn.primary').length }; }, id);
  ok(u.s === 'cover:true,s0:true' && u.n === 2 && u.blue === 1, 'a YouTube link brings its cover and a second still; a still like the cover is left out ' + JSON.stringify(u));
  ok((await page.evaluate(async id => PP_CLIPS.addLink(id, 'https://www.youtube.com/watch?v=abcdefghijk'), id)).had, 'the same video is not added twice');
  // A post read in a quiet tab, and one that shows nothing three times in a row.
  u = await page.evaluate(async ({ id, base }) => {
    const was = PP_SOCIAL.openQuiet; let to = '/post'; PP_SOCIAL.openQuiet = () => was(base + to);
    const a = await PP_CLIPS.addLink(id, 'https://www.instagram.com/reel/Hail123/'); to = '/silent'; const e = [];
    for (let i = 0; i < 3; i++) e.push((await PP_CLIPS.addLink(id, 'https://www.instagram.com/reel/None12' + i + '/')).err);
    PP_SOCIAL.openQuiet = was;
    const w = (await PP_VIDEO.alerts(null)).map(x => x[1]).join(); await chrome.storage.local.remove('vidOdd');
    return { t: a.clip && a.clip.title, s: a.clip && a.clip.stills.length, e: e.join(), w };
  }, { id, base });
  ok(u.t === 'Hail night' && u.s === 1 && u.e === 'wall,wall,wall' && /covers on Instagram/.test(u.w), 'an Instagram post gives its cover; three in a row without a picture give an early warning ' + JSON.stringify(u));

  // ---- 12 a dropped-in video (made here with the browser's own recorder)
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d'), st = c.captureStream(25), rec = new MediaRecorder(st, { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 3e6 }), parts = [];
    rec.ondataavailable = e => parts.push(e.data); const end = new Promise(r => { rec.onstop = r; }); const A = [window.__draw('scene', 7), window.__draw('dark', 1), window.__draw('scene', 9)];
    rec.start(); const t0 = performance.now(); while (performance.now() - t0 < 3600) { x.drawImage(A[Math.min(2, Math.floor((performance.now() - t0) / 1200))], 0, 0); await new Promise(r => setTimeout(r, 40)); } rec.stop(); await end;
    const d = new DataTransfer(); d.items.add(new File(parts, 'pier waterspout.webm', { type: 'video/webm' }));
    document.getElementById('vsDrop').dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true }));
  }).catch(e => ok(false, 'making the test video: ' + e.message));
  await page.waitForFunction(() => /pier waterspout/.test((document.getElementById('vsVList') || {}).innerText || ''), null, { timeout: 60000 });
  u = await page.evaluate(async id => { const v = (await PP_CLIPS.list(id))[0], P = await PP_CLIPS.pics(v.id); return { t: v.title, len: v.len, on: v.stills.filter(s => s.on).map(s => s.t), dark: v.stills.some(s => s.why === 'dark'), keys: Object.keys(v).join(), img: Object.values(P).every(p => p.b.type === 'image/jpeg') }; }, id);
  ok(u.t === 'pier waterspout' && u.len > 2 && u.len < 6 && u.on.length === 2 && u.on[1] - u.on[0] > 1 && !u.dark && u.img, 'a dropped-in video gives two stills from different moments, and only stills are kept ' + JSON.stringify(u));
  ok((await page.evaluate(async id => (await PP_CLIPS.addFile(id, new File(['nothing'], 'x.mov', { type: 'video/quicktime' }))).err, id)) === 'play', 'a file the browser cannot play is said so');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-videos.png' });

  // ---- the search with the ticked stills
  await page.click('[data-act="vsvall"]'); await page.waitForTimeout(1500);
  const J = await page.evaluate(async id => { const l = await PP_CLIPS.list(id), j = await RS_DB.get('jobs', l[0].job); return { id: j.id, kind: j.kind, bg: j.bg, n: j.pics.length, vids: new Set(j.pics.map(p => p.vid.clip)).size, line: (await chrome.storage.local.get('fcBgJobs')).fcBgJobs, fc: j.pics.some(p => p.fcId) }; }, id);
  ok(J.kind === 'video' && J.bg && J.n === 5 && J.vids === 3 && J.line.includes(J.id) && !J.fc, 'one click searches every new video with its ticked stills, in the background ' + JSON.stringify(J));
  await page.waitForTimeout(500);
  ok(/In line|Searching|Pause/.test(await page.evaluate(() => document.getElementById('vsVList').innerText)) && await page.evaluate(() => document.querySelector('.vs-still input').disabled), 'each video says how far its search is');
  await page.evaluate(() => chrome.storage.local.set({ fcBgJobs: [] }));

  // The results come back: what the search page does when every picture of a still is checked.
  const S = await ctx.newPage(); S.on('pageerror', e => errs.push('search page: ' + e.message));
  await S.goto(url('revsearch.html?view=past')); await S.waitForFunction(() => typeof maybeIngest === 'function' && typeof PP_CLIPS !== 'undefined');
  const feed = links => S.evaluate(async ({ J, links }) => {
    if (!window.__j) { window.__j = await RS_DB.get('jobs', J); window.verdict = l => l.v; window.autoDone = () => {}; }     // eslint-disable-line
    job = window.__j; let n = 0;
    for (const [i, l] of links.entries()) { const p = job.pics[i]; p.ingested = false; p.runs = { google: { state: 'done', count: l.length }, bing: { state: 'done', count: l.length }, yandex: { state: 'done', count: 0 } }; p.links = l; maybeIngest(p); n++; }
    for (let i = 0; i < 200 && INGESTING.size; i++) await new Promise(r => setTimeout(r, 100));
    return [n, INGESTING.size, job.pics.filter(p => p.ingested).length];
  }, { J: J.id, links });
  const lk = (u, v, pct, o) => ({ key: u, url: u, site: new URL(u).hostname, title: 'T', thumb: '', img: base + '/yt/abcdefghijk/maxresdefault.jpg', engines: ['google'], v, pct, ...o });
  const order = await page.evaluate(async J => (await RS_DB.get('jobs', J)).pics.map(p => p.vid.s), J.id), cv = order.lastIndexOf('cover'), st = order.findIndex(s => s !== 'cover');
  const links = order.map(() => []);
  links[cv] = [lk(base + '/credit', 'maybe', 71, { engines: ['bing'] }), lk('https://www.instagram.com/p/Other1/', 'same', 95, { title: 'Bay Cook (@baycook) on Instagram' }), lk('https://www.instagram.com/p/Mine1/', 'same', 99, { title: 'Skyline Storm (@skyline.storm) on Instagram' }), lk('https://x.com/skystorm/status/99', 'same', 99), lk('https://partner.example/a', 'same', 99), lk(base + '/no', 'no', 5)];
  links[st] = [lk(base + '/silent', 'same', 93)];
  const fed = await feed(links);
  u = await page.evaluate(async id => { const r = await PP_VIDEO.results(id), l = await PP_CLIPS.list(id); return { i: Object.values(r.items).map(x => [new URL(x.url).pathname, x.kind, x.tk, !!x.pub, x.need || 0].join(' ')).sort(), all: await FC.DB.count ? (await FC.allCopies()).length : 0, done: await Promise.all(l.map(async v => (await PP_CLIPS.stateOf(v, new Map())).s)), src: Object.values(r.items).map(x => x.src.join()).sort() }; }, id);
  ok(fed[1] === 0 && fed[2] === 5 && u.done.every(x => x === 'done'), 'every still\'s answer is taken once ' + JSON.stringify([fed, u.done]));
  ok(u.i.join() === '/credit credit credit true 0,/p/Other1/ same social true 0,/silent same none true 0' || u.i.join() === '/credit credit credit true 0,/p/Other1/ same social false 0,/silent same none true 0', 'their own posts, allowed sites and wrong pictures are left out; a page that names nobody is found by its picture, and read for its date: ' + u.i.join());
  ok(u.all === 0 && /google:pics:0/.test(u.src.join()), 'nothing goes to All copies');

  // ---- 14 the same video check
  await page.goto(url('app.html#video?tab=results')); await page.reload(); await page.waitForSelector('#csList .cs-li');
  await page.evaluate(() => document.querySelector('#csList .cs-li[data-v*="/silent"]').click()); await page.waitForSelector('#csDetail[data-k*="/silent"] .cs-pics.two');
  u = await page.evaluate(() => ({ g: [...document.querySelectorAll('#csList .cs-li')].length, s: document.querySelector('#csSoc [data-v="social"]').innerText.replace(/\D/g, ''), p: document.querySelectorAll('.cs-pics img').length, t: document.getElementById('csDetail').innerText, on: document.querySelectorAll('.cs-ans.on').length, ov: document.documentElement.scrollWidth - innerWidth }));
  ok(u.g === 2 && u.s === '1' && u.p === 2 && /Same picture as the client's video, 93%/.test(u.t) && /Found by the still at 0:0\d\./.test(u.t) && !u.on && u.ov <= 0, 'the page shows both pictures side by side, how sure, which still found it, and no answer is suggested ' + JSON.stringify(u));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-pair.png', fullPage: true });
  await page.click('#csDetail [data-act="vscmp"]'); let cmp = null;
  for (let i = 0; i < 100 && !cmp; i++) { cmp = ctx.pages().find(p => /compare\.html\?from=revsearch/.test(p.url())); if (!cmp) await page.waitForTimeout(100); }
  ok(cmp, 'Compare opens the still beside their picture'); if (cmp) await cmp.close();
  await page.evaluate(() => document.querySelector('#csList .cs-li[data-v*="/credit"]').click()); await page.waitForSelector('#csDetail[data-k*="/credit"]');
  await page.click('#csDetail [data-s="stolen"]'); await page.waitForTimeout(400);
  // ---- the stats
  u = await page.evaluate(async () => { const O = await PP_VIDEO.numbers(30), t = (await PP_VIDEO.statLines(30)).join('\n'); return { c: O.clips, g: O.group.pics && O.group.pics.n, t, leak: /Skyline|skyline|pier|127\.0|Hail/.test(t) }; });
  ok(u.c.n === 3 && u.c.files === 1 && u.c.searched === 3 && u.c.used === 2 && u.g === 3 && /Pictures own/.test(u.t) && !u.leak, 'the stats count videos, searches and which pictures find pages, without names ' + JSON.stringify([u.c, u.g, u.leak]));
  // A page that is gone when its text is read later leaves the list; an answered one stays.
  page404 = true;
  u = await page.evaluate(async ({ id, base }) => { const c = await PP_VIDEO.client(id); await PP_VIDEO.onePage(c, { url: base + '/silent', title: '' }); return Object.values((await PP_VIDEO.results(id)).items).map(x => x.st).sort().join(); }, { id, base });
  ok(u === 'new,stolen', 'a page that is gone when read later leaves the list, an answered one stays: ' + u);

  for (const w of [1700, 1100, 420]) for (const t of ['videos', 'results', 'stats']) { await page.setViewportSize({ width: w, height: 950 }); await page.goto(url('app.html#video?tab=' + t)); await page.waitForTimeout(400); const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) ok(false, t + ' at ' + w + ' scrolls sideways by ' + o); if (process.env.SHOT && w !== 1100) await page.screenshot({ path: `${process.env.SHOT}-p2-${t}-${w}.png`, fullPage: true }); }
  // ---- a client taken away takes its videos along, and Undo brings them back
  u = await page.evaluate(async id => { const k = (await PP_CLIPS.list(id))[0].id, undo = await PP_VIDEO.remove(id), a = [(await PP_CLIPS.list(id)).length, Object.keys(await PP_CLIPS.pics(k)).length]; await undo(); return [...a, (await PP_CLIPS.list(id)).length, Object.keys(await PP_CLIPS.pics(k)).length > 0].join(); }, id);
  ok(u === '0,0,3,true', 'removing a client removes its videos and stills, Undo brings them back ' + u);
  ok(!errs.length, 'no errors on the pages ' + errs.slice(0, 3).join(' | '));
  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
