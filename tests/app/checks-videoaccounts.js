// Video search (Ben, 2026-12-30): any kind of link, handle, name or number of an account works, and the
// YouTube channel it opens is shown by its name. Made-up channels on a local server. LIVE=1 asks YouTube itself.
const http = require('http');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const A = 'UCaaaaaaaaaaaaaaaaaaaaaa', B = 'UCbbbbbbbbbbbbbbbbbbbbbb', N = 'UCnnnnnnnnnnnnnnnnnnnnnn'; let down = false;
  const chan = (cid, h, name) => `<script>var d={"channelMetadataRenderer":{"title":${JSON.stringify(name)},"externalId":"${cid}"${h ? `,"vanityChannelUrl":"http://www.youtube.com/@${encodeURIComponent(h)}"` : ''}}}</script>`;
  const one = chan(A, 'SKYLINER', 'SKYLINE TV - NATIONAL / \u0026 Storms'), two = chan(B, 'skyliner7651', 'skyliner'), PAGES = { '/SKYLINER': one, '/@SKYLINER': one, '/c/SkylineTV': one, ['/channel/' + A]: one, '/user/SKYLINER': two, '/@skyliner7651': two, '/@bölgeTV': chan(A, 'bölgeTV', 'Bölge'), ['/channel/' + N]: chan(N, '', 'No Handle Channel') };
  const srv = http.createServer((q, s) => {
    const U = new URL(q.url, 'http://x'), P = decodeURIComponent(U.pathname), send = (c, b) => { s.writeHead(c, { 'content-type': 'text/html; charset=utf-8' }); s.end(b); };
    if (down) return send(503, 'no');
    if (P === '/oembed') return /abcdefghijk/.test(U.search) ? send(200, JSON.stringify({ author_name: 'x', author_url: 'https://www.youtube.com/@SKYLINER' })) : send(401, 'private');
    if (P === '/results') return /nothing/.test(U.search) ? send(200, '{}') : send(200, [[A, 'SKYLINER', 'SKYLINE TV'], [B, 'skyliner7651', 'skyliner']].map(([c, h, n]) => `"channelRenderer":{"channelId":"${c}","title":{"simpleText":"${n}"},"x":{"url":"/@${h}"},"subscriberCountText":{"simpleText":"12.5K subscribers"}}`).join());
    if (P === '/feeds/videos.xml') return send(200, '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>');
    return PAGES[P] ? send(200, PAGES[P]) : send(/^\/@|\/.*\//.test(P) ? 404 : 500, 'no');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const { ctx, url } = await start();
  if (!process.env.LIVE) await ctx.addInitScript(b => { globalThis.PP_SHELF_YT = b; }, 'http://127.0.0.1:' + srv.address().port);
  const page = await ctx.newPage(); await page.setViewportSize({ width: 1700, height: 950 });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url('app.html#video')); await page.waitForSelector('#vsEmpty');
  const find = (n, t) => page.evaluate(([n, t]) => PP_VIDEO.find(n, t), [n, t]);
  if (process.env.LIVE) {
    page.on('response', x => /youtube/.test(x.url()) && console.log('  ', x.status(), x.url().slice(0, 100))); page.on('requestfailed', x => console.log('  failed', x.url().slice(0, 90), x.failure().errorText)); page.on('console', m => /outube|CORS/.test(m.text()) && console.log('  ', m.text().slice(0, 200)));
    for (const t of ['https://www.youtube.com/NASA', '@NASA', 'youtube.com/user/NASAtelevision', 'nasa television', 'https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/nobodyhasthisname98765']) console.log(t, '=>', JSON.stringify(await find('yt', t)));
    srv.close(); await ctx.close(); return;
  }
  // ---- YouTube, every way to write a channel
  for (const t of ['https://www.youtube.com/SKYLINER', 'youtube.com/SKYLINER/videos', 'https://m.youtube.com/@SKYLINER?si=abc', '@SKYLINER', 'SKYLINER', 'https://www.youtube.com/c/SkylineTV/featured', 'https://www.youtube.com/channel/' + A, A, 'https://youtu.be/abcdefghijk?si=1', 'https://www.youtube.com/watch?v=abcdefghijk&t=3', 'https://www.youtube.com/shorts/abcdefghijk']) {
    const r = await find('yt', t); ok(r.a && r.a.cid === A && r.a.h === 'SKYLINER' && r.a.name === 'SKYLINE TV - NATIONAL / & Storms' && r.a.url === 'https://www.youtube.com/@SKYLINER', t + ' is the right channel ' + (r.a ? '' : JSON.stringify(r)));
  }
  let r = await find('yt', 'https://www.youtube.com/user/SKYLINER'); ok(r.a && r.a.cid === B && r.a.h === 'skyliner7651', '/user/ with the same word is another channel, and stays so');
  r = await find('yt', 'https://www.youtube.com/@b%C3%B6lgeTV'); ok(r.a && r.a.h === 'bölgeTV', 'a handle with other letters works');
  r = await find('yt', N); ok(r.a && r.a.h === N && r.a.name === 'No Handle Channel', 'a channel with no handle keeps its number and shows its name');
  r = await find('yt', 'Skyline TV'); ok(r.pick && r.pick.length === 2 && r.pick[0].cid === A && r.pick[0].subs === '12.5K subscribers', 'a name with spaces gives channels to choose from');
  r = await find('yt', 'https://www.youtube.com/skylinetypo'); ok(r.pick && r.q === 'skylinetypo', 'a link nobody has gives the closest channels');
  r = [await find('yt', '@nothing'), await find('yt', 'https://youtu.be/zzzzzzzzzzz'), await find('yt', 'https://www.youtube.com/playlist?list=PL1')]; ok(r.every(x => x.why && !x.a), 'no such channel, a private video and a playlist each say why: ' + r.map(x => x.why).join(' | '));
  // ---- the other networks
  const same = async (net, h, l) => { for (const t of l) { const r = await find(net, t); ok(r.a && r.a.net === net && r.a.h === h, `${net}: ${t} ${r.a && r.a.h === h ? '' : JSON.stringify(r)}`); } };
  await page.evaluate(() => { PP_SOCIAL.unshort = async u => /vm\.tiktok|\/t\//.test(u) ? 'https://www.tiktok.com/@sky.live/video/1' : /share/.test(u) ? 'https://www.facebook.com/skystorm/videos/1' : ''; });
  await same('ig', 'sky.live', ['@sky.live', 'https://www.instagram.com/sky.live/?hl=en', 'instagram.com/sky.live/reels/', 'https://instagram.com/@sky.live', 'https://www.instagram.com/sky.live/reel/Abc/', 'https://www.instagram.com/stories/sky.live/123/']);
  await same('tt', 'sky.live', ['sky.live', 'https://www.tiktok.com/@sky.live?lang=en', 'tiktok.com/sky.live', 'https://m.tiktok.com/@sky.live/video/1', 'https://vm.tiktok.com/ZMabc/', 'tiktok.com/t/ZTabc/']);
  await same('fb', 'skystorm', ['skystorm', 'https://m.facebook.com/skystorm/', 'fb.com/skystorm', 'https://web.facebook.com/skystorm/reels/', 'https://www.facebook.com/share/1Abc/', 'https://www.facebook.com/pg/skystorm/videos']);
  await same('fb', '100089990001', ['https://www.facebook.com/profile.php?id=100089990001', 'https://www.facebook.com/people/Sky-Storm/100089990001/', 'https://www.facebook.com/p/Sky-Storm-100089990001/', 'https://www.facebook.com/pages/Sky-Storm/100089990001', 'https://www.facebook.com/pages/category/Media/Sky-Storm-100089990001/']);
  await same('x', 'sky_live', ['@sky_live', 'https://twitter.com/sky_live', 'mobile.twitter.com/sky_live/status/1', 'https://x.com/@sky_live', 'https://x.com/sky_live/media', 'https://twitter.com/intent/user?screen_name=sky_live']);
  r = [await find('ig', 'https://www.instagram.com/reel/Abc123/'), await find('fb', 'https://www.facebook.com/groups/123'), await find('ig', 'Sky Live'), await find('tt', 'https://example.com/sky')]; ok(r.every(x => x.why && !x.a), 'what is not an account says why: ' + r.map(x => x.why).join(' | '));
  // ---- on the card
  await page.click('#vsEmpty [data-act="csnew"]'); await page.fill('#cn-name', 'Skyline Storm'); await page.press('#cn-name', 'Enter'); await page.waitForSelector('#vsAsk'); await page.click('[data-act="cscard"]'); await page.waitForSelector('#vsCard');
  const put = async (k, v) => { await page.fill(`[data-vsadd="${k}"]`, v); await page.press(`[data-vsadd="${k}"]`, 'Enter'); await page.waitForFunction(() => !VS.finding); await page.waitForTimeout(400); };
  const card = () => page.evaluate(async () => (await PP_VIDEO.clients())[0].acc);
  await put('yt', 'https://www.youtube.com/SKYLINER'); await put('yt', 'youtube.com/c/SkylineTV');
  let c = await card(), t = await page.innerText('#vsCard'); ok(c.yt.length === 1 && /SKYLINE TV - NATIONAL \/ & Storms\s*@SKYLINER/.test(t), 'the card shows the channel by name and handle, once');
  await put('yt', 'Skyline TV'); await page.waitForSelector('.vs-which');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-1700.png' });
  t = await page.innerText('.vs-which'); ok(/12\.5K subscribers/.test(t) && /Added/.test(t), 'a name shows the channels to choose from, and says which one is on the card');
  await page.setViewportSize({ width: 420, height: 900 }); await page.waitForTimeout(300); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs off a narrow window');
  if (process.env.SHOT) await page.locator('.vs-which').screenshot({ path: process.env.SHOT + '-420.png' });
  await page.setViewportSize({ width: 1700, height: 950 });
  await page.click('.vs-which [data-act="vspickyt"]'); await page.waitForFunction(() => !document.querySelector('.vs-which')); c = await card(); ok(c.yt.length === 2 && c.yt[1].cid === B, 'the picked one is added');
  await put('ig', 'https://www.instagram.com/reel/Abc123/'); ok(await page.inputValue('[data-vsadd="ig"]') === 'https://www.instagram.com/reel/Abc123/', 'what did not work stays in the box to correct');
  await page.fill('[data-vsadd="ig"]', '');
  down = true; await put('yt', 'youtube.com/channel/' + N); down = false; c = await card(); ok(c.yt.length === 3 && c.yt[2].wait && /not checked yet/.test(await page.innerText('#vsCard')), 'YouTube not answering: added, and says it is not checked yet');
  // ---- the daily look follows the link as written, also for cards made before this
  await page.evaluate(async () => { await PP_VIDEO.edit((await PP_VIDEO.clients())[0].id, x => { x.acc = { ig: [], tt: [], fb: [], x: [], yt: [{ h: 'SKYLINER', url: 'https://www.youtube.com/user/SKYLINER' }] }; }); await PP_SHELF.lookNow((await PP_VIDEO.clients())[0].id); });
  c = await card(); ok(c.yt[0].cid === B && c.yt[0].h === 'skyliner7651' && c.yt[0].name === 'skyliner', 'an older /user/ link on a card is put right by the daily look ' + JSON.stringify(c.yt[0]));
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  srv.close(); await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
