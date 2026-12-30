// Video search, part 3 (Ben's pick 9, 2026-12-30): each video client's accounts are looked at once a day
// and new videos go on the shelf, searched only when you press Search. Made-up accounts on a local server.
const http = require('http');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const hits = []; let PICS = [], more = false, mode = '';
  const srv = http.createServer((q, s) => {
    const U = new URL(q.url, 'http://x'), P = U.pathname; hits.push(P);
    const send = (c, b, t = 'text/html') => { s.writeHead(c, { 'content-type': t }); s.end(b); };
    const img = n => `<img src="/pic/${n}.jpg" width="200" height="200" alt="Video ${n}">`;
    if (/^\/pic\//.test(P) || /^\/yt\/.*(maxresdefault|maxres1)\.jpg$/.test(P)) { const n = /maxres1/.test(P) ? 6 : parseInt((/(\d+)/.exec(P) || [])[1] || 1, 10); return send(200, PICS[n % PICS.length], 'image/jpeg'); }
    if (P === '/ig/skyline.storm') {
      if (mode === 'robot') return send(200, '<div id="captcha-box">Confirm that you are human</div>');
      if (mode === 'wall') return send(200, '<p>Log in to see photos and videos</p>');
      const reel = n => `<a href="https://www.instagram.com/skyline.storm/reel/Reel${n}x/">${img(n)}</a>`;
      return send(200, `<a href="https://www.instagram.com/skyline.storm/reel/Pinned1/"><svg aria-label="Pinned post"></svg>${img(9)}</a>${more ? reel(20) : ''}${[1, 2, 3, 4, 5, 6, 7, 8].map(reel).join('')}<a href="https://www.instagram.com/skyline.storm/p/Photo1x/">${img(3)}</a><a href="https://www.instagram.com/skyline.storm/p/Clip99x/"><svg aria-label="Clip"></svg>${img(4)}</a>`);
    }
    if (P === '/tt/skylinelive') return send(200, `<a href="https://www.tiktok.com/@skylinelive/video/7300000000000000001" style="display:block;width:200px;height:200px;background-image:url('http://${q.headers.host}/pic/5.jpg')">x</a>`);
    if (P === '/x/SkyX') {
      const post = (who, id, inner) => `<article><div>${who}</div><a href="https://x.com/${who}/status/${id}">4h</a><div lang="en">Post ${id}</div>${inner}</article>`, vid = n => `<video poster="http://${q.headers.host}/pic/ext_tw_video_thumb/${n}.jpg"></video>`;
      if (mode === 'xnone') return send(200, post('SkyX', '2138000000000000009', 'words only'));
      if (mode === 'xodd') return send(200, '<script>document.cookie = "twid=u1"</script><p>Something went wrong. Try reloading.</p>');
      if (mode === 'xout') return send(200, '<p>Log in or sign up to see posts</p>');
      return send(200, post('SkyX', '2138281763533185116', vid(1)) + post('skyx', '2138272546772373651', `<img src="http://${q.headers.host}/pic/ext_tw_video_thumb/2.jpg">`) + post('Other', '2138268545788068283', vid(3)) + post('SkyX', '2138041071963636009', 'a photo'));
    }
    if (P === '/@SkylineTV') return send(200, '<script>var d={"externalId":"UCabcdefghijklmnopqrstuv"}</script>');
    if (P === '/feeds/videos.xml') return U.searchParams.get('channel_id') === 'UCabcdefghijklmnopqrstuv' ? send(200, `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom"><entry><yt:videoId>abcdefghij1</yt:videoId><title>Pier at dawn</title><link rel="alternate" href="https://www.youtube.com/shorts/abcdefghij1"/><published>2026-12-20T10:00:00+00:00</published></entry></feed>`, 'text/xml') : send(404, 'no');
    if (P === '/post') return send(200, '<meta property="og:title" content="Hail night"><meta property="og:image" content="/pic/1.jpg">');
    send(404, 'no');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const { ctx, url } = await start();
  await ctx.addInitScript(b => { globalThis.PP_CLIPS_YT = b + '/yt/'; globalThis.PP_SHELF_YT = b; globalThis.PP_SHELF_URL = a => b + '/' + a.net + '/' + a.h; globalThis.PP_VIDEO_GAP = 0; }, base);
  const page = await ctx.newPage(); await page.setViewportSize({ width: 1700, height: 950 });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url('app.html#video')); await page.waitForSelector('#vsEmpty');
  PICS = (await page.evaluate(async () => { const out = []; for (let k = 1; k <= 11; k++) { const c = document.createElement('canvas'); c.width = 480; c.height = 480; const x = c.getContext('2d'); let r = k * 7919; const n = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 150; i++) { x.fillStyle = `hsl(${n() * 360},50%,${20 + n() * 60}%)`; x.fillRect(n() * 480, n() * 480, 20 + n() * 90, 10 + n() * 60); } const b = await new Promise(q => c.toBlob(q, 'image/jpeg', 0.9)); out.push([...new Uint8Array(await b.arrayBuffer())]); } return out; })).map(b => Buffer.from(b));
  const id = await page.evaluate(async () => { const c = await PP_VIDEO.add('Skyline Storm'); await PP_VIDEO.edit(c.id, x => { x.acc.ig.push({ h: 'skyline.storm', url: '' }); x.acc.tt.push({ h: 'skylinelive', url: '' }); x.acc.yt.push({ h: 'SkylineTV', url: '' }); }); return c.id; });

  // ---- by itself: one account a turn, each once a day
  let u = await page.evaluate(async id => { const n = []; for (let i = 0; i < 5; i++) n.push(await PP_SHELF.step()); const l = await PP_CLIPS.list(id); return { n: n.join(), v: l.map(v => v.net + ':' + v.post).sort().join(), pub: l.filter(v => v.net !== 'ig').every(v => v.pub > 0), t: l.find(v => v.net === 'yt').title, s: l.find(v => v.net === 'yt').stills.length, th: l.every(v => /^data:image/.test(v.stills[0].th)) }; }, id);
  ok(u.n === 'true,true,true,false,false', 'three accounts take three turns, then nothing until tomorrow ' + u.n);
  ok(u.v === 'ig:Reel1x,ig:Reel2x,ig:Reel3x,ig:Reel4x,ig:Reel5x,ig:Reel6x,tt:7300000000000000001,yt:abcdefghij1', 'the first look brings the newest 6 videos of an account; photos and pinned posts are left out: ' + u.v);
  ok(u.pub && u.t === 'Pier at dawn' && u.s === 2 && u.th, 'YouTube comes from its feed with its date and stills, a TikTok cover set as a background is read too');
  more = true;
  u = await page.evaluate(async id => { const r = await PP_SHELF.lookNow(id), l = await PP_CLIPS.list(id); return [r.n, r.bad, r.of, l[0].post, l.length].join(); }, id);
  ok(u === '1,0,3,Reel20x,9', 'the next look brings only the new one: ' + u);

  // ---- X (Ben, 2026-12-30): its Media tab asks for a sign-in, so the profile's own posts with a player are read
  u = await page.evaluate(async () => { const was = globalThis.PP_SHELF_URL; globalThis.PP_SHELF_URL = null; const p = PP_SHELF.pageOf({ net: 'x', h: 'SkyX' }); globalThis.PP_SHELF_URL = was; const c = await PP_VIDEO.add('X Client'); await PP_VIDEO.edit(c.id, y => { y.acc.x.push({ h: 'SkyX', url: '' }); }); const r = await PP_SHELF.look(await PP_VIDEO.client(c.id), { net: 'x', h: 'SkyX' }), l = await PP_CLIPS.list(c.id); return { id: c.id, p, n: r.n, posts: l.map(v => v.post).sort().join(), t: l[0].title, day: new Date(Math.max(...l.map(v => v.pub))).toISOString().slice(0, 10) }; });
  const xid = u.id;
  ok(u.p === 'https://x.com/SkyX' && u.n === 2 && u.posts === '2138272546772373651,2138281763533185116' && /^Post 21382/.test(u.t) && u.day === '2026-12-30', 'X: their own posts with a video, not a repost or a photo, with their words and date ' + JSON.stringify(u));
  for (const [m, re, say] of [['xnone', /No videos among its latest posts/, 'no recent videos'], ['xout', /Signed out there/, 'signed out'], ['xodd', /could not read it\. You are signed in/, 'signed in, but not readable']]) {
    mode = m; await page.evaluate(async id => { await PP_SHELF.look(await PP_VIDEO.client(id), { net: 'x', h: 'SkyX' }); VS.cl = id; location.hash = '#video?tab=videos'; await render(true); }, xid); await page.waitForTimeout(400);
    u = await page.innerText('#vsReads'); ok(re.test(u), 'it says apart: ' + say + ' (' + u.split('\n').slice(-3).join(' ') + ')');
  }
  mode = ''; await page.evaluate(async ([id, first]) => { await PP_VIDEO.remove(id); VS.cl = first; }, [xid, id]);

  // ---- the page
  await page.goto(url('app.html#video?tab=videos')); await page.reload(); await page.waitForSelector('.vs-new1');
  u = await page.evaluate(() => ({ n: document.querySelectorAll('.vs-new1').length, tab: document.querySelector('.cs-h2').innerText, blue: [...document.querySelectorAll('.vs .btn.primary')].map(b => b.innerText).join(), r: document.getElementById('vsReads').innerText, list: !!document.getElementById('vsVList'), ov: document.documentElement.scrollWidth - innerWidth }));
  ok(u.n === 9 && /Their videos/.test(u.tab) && u.blue === 'Search all 9' && !u.list && /Public feed/.test(u.r) && /@skylinelive/.test(u.r) && u.ov <= 0, 'the shelf shows the new videos and how each account is read ' + JSON.stringify(u).slice(0, 400));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-shelf.png', fullPage: true });
  await page.click('.vs-new1:nth-child(9) [data-act="vswhide"]'); await page.waitForTimeout(400);
  u = await page.evaluate(async id => { await PP_SHELF.lookNow(id); return (await PP_CLIPS.list(id)).length; }, id);
  ok(u === 8, 'one you do not want is gone and does not come back: ' + u);

  // ---- search one from the shelf: its stills are read first, the cover is enough when that fails
  await page.reload(); await page.waitForSelector('.vs-new1');
  await page.evaluate(b => { const was = PP_SOCIAL.openQuiet; PP_SOCIAL.openQuiet = () => was(b + '/post'); }, base);
  await page.click('.vs-new1:nth-child(1) input'); await page.waitForTimeout(400);
  ok(/Search the picked one/.test(await page.evaluate(() => document.querySelector('[data-act="vswgo"]').innerText)), 'picking one searches only that one');
  await page.click('[data-act="vswgo"]'); await page.waitForSelector('.vs-vid', { timeout: 40000 });
  u = await page.evaluate(async id => { const v = (await PP_CLIPS.list(id)).find(x => x.job), j = await RS_DB.get('jobs', v.job); await chrome.storage.local.set({ fcBgJobs: [] }); return [v.post, v.thin, j.pics.length, j.kind, document.querySelectorAll('.vs-new1').length, document.querySelectorAll('.vs-vid').length].join(); }, id);
  ok(u === 'Reel20x,,1,video,7,1', 'it moves from the shelf to the searched videos: ' + u);

  // ---- what goes wrong is said, and warned about
  await page.reload(); mode = 'wall';
  u = await page.evaluate(async id => { const c = await PP_VIDEO.client(id), a = { net: 'ig', h: 'skyline.storm' }, e = []; for (let i = 0; i < 2; i++) e.push((await PP_SHELF.look(c, a)).err); return { e: e.join(), w: (await PP_VIDEO.alerts(null)).map(x => x[1] + ' ' + x[2]).join() }; }, id);
  ok(u.e === 'wall,wall' && /New videos on Instagram can't be read/.test(u.w) && /Sign in/.test(u.w) && !/TikTok/.test(u.w), 'signed out twice gives an early warning for that network only ' + JSON.stringify(u));
  mode = 'robot';
  u = await page.evaluate(async id => { const c = await PP_VIDEO.client(id); return (await PP_SHELF.look(c, { net: 'ig', h: 'skyline.storm' })).err; }, id);
  ok(u === 'robot', 'a robot check is left alone, never counted as no new videos');
  u = await page.evaluate(async () => { const O = await PP_VIDEO.numbers(30), t = (await PP_VIDEO.statLines(30)).join('\n'); return { s: O.shelf, t: /Shelf ig: accounts 1/.test(t), leak: /skyline|Skyline|Reel|Pier/.test(t), h: O.help.map(x => x[0]).join() }; });
  ok(u.s.ig.bad === 1 && u.s.ig.searched === 0 && u.s.yt.n === 1 && u.t && !u.leak && /signin/.test(u.h), 'the stats count accounts, new videos and what was used, without names ' + JSON.stringify(u));
  await page.goto(url('app.html#video?tab=stats')); await page.reload(); await page.waitForSelector('#vsShelfStats');
  // ---- off for a client
  await page.goto(url('app.html#video?tab=videos')); await page.waitForSelector('#vsReads'); hits.length = 0;
  await page.click('[data-act="vsshelf"][data-v="off"]'); await page.waitForTimeout(400);
  u = await page.evaluate(async id => { const d = await FC.meta.get('vidLook:' + id); for (const k in d.acc) d.acc[k].at = 1; await FC.meta.set('vidLook:' + id, d); return PP_SHELF.step(); }, id);
  ok(u === false && !hits.some(h => /^\/(ig|tt|feeds)/.test(h)), 'switched off, no account is looked at');
  for (const w of [1100, 420]) { await page.setViewportSize({ width: w, height: 950 }); await page.waitForTimeout(400); const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) ok(false, 'videos at ' + w + ' scrolls sideways by ' + o); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-shelf-${w}.png`, fullPage: true }); }
  ok(!errs.length, 'no errors on the page ' + errs.slice(0, 3).join(' | '));
  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
