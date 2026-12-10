// Video controls on Instagram (Ben's picks, 2026-11-30): PageProof's bar shows over the video the
// mouse is on, videos wait for you (no autoplay), the keys play / pause / step a frame / jump,
// stop at the end (no looping), the seek bar, the bar is hidden while a capture runs and never in
// the HTML backup, Settings › General switches, saving a frame and "Search this frame".
// A pretend Instagram Reel page and a 6-second test clip only.
const fs = require('fs');
const path = require('path');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const CLIP = fs.readFileSync(path.join(__dirname, 'fixtures', 'clip.webm'));
(async () => {
  const { ctx, sw, url } = await start();
  await ctx.route('https://www.instagram.com/**', r => {
    const u = r.request().url();
    if (u.endsWith('/clip.webm')) {
      // Answer "part of the file" questions like a real video server, so the video can be seeked.
      const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '');
      if (!m) return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes' }, body: CLIP });
      const a = +m[1], b = m[2] ? Math.min(+m[2], CLIP.length - 1) : CLIP.length - 1;
      return r.fulfill({ status: 206, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${CLIP.length}` }, body: CLIP.subarray(a, b + 1) });
    }
    r.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><html><body style="margin:0;background:#fff">
      <div style="height:80px">header</div>
      <article><div style="position:relative;width:468px;height:585px;margin-left:300px">
        <video id="v" src="https://www.instagram.com/clip.webm" muted autoplay loop playsinline style="width:468px;height:585px;object-fit:cover;display:block"></video>
        <div id="cover" style="position:absolute;inset:0"></div>
        <button id="igmute" style="position:absolute;right:12px;bottom:12px;width:28px;height:28px;border-radius:50%">M</button></div></article>
      <script>
        // Like Instagram: a click on a Reel plays or pauses it, and the page keeps its own idea of
        // whether the video should play (a play it didn't start is stopped again).
        window.igClicks = 0; window.igWantsPlay = false;
        // Like the real sites (2026-12-01): only a press (pointer down, then up) counts, a lone click does nothing.
        let down = false;
        cover.addEventListener('pointerdown', () => { down = true; });
        cover.addEventListener('pointerup', () => { if (!down) return; down = false; igClicks++; igWantsPlay = v.paused; if (igWantsPlay) v.play(); else v.pause(); });
        v.addEventListener('play', () => { if (!igWantsPlay && igClicks) setTimeout(() => v.pause(), 50); });
        igmute.onclick = () => { v.muted = !v.muted; };
      </script>
      <input id="comment" style="margin:20px" placeholder="Add a comment"></body></html>` });
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  const V = fn => page.evaluate(fn);
  const shown = () => V(() => { const b = document.querySelector('pageproof-vidbar'); return !!b && b.style.display === 'block'; });
  // Where the panel's parts are: 236 px wide, 12 px left of the video, centred on it (180 px tall);
  // seek line 76 px from its top, first button row 109 px, play button 30 px from its left.
  // The panel's height (it grew a "Posted" row on 2026-12-10), read from PageProof's own side.
  const vstate = async u => sw.evaluate(async u2 => { const [t] = await chrome.tabs.query({ url: u2 }); const [r] = await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => window.__ppVid && window.__ppVid.state() }); return r.result; }, u);
  const P = { left: 300 - 12 - 236, top: 80 + 585 / 2 - 90 };
  // A real-shaped Instagram code: it holds 3 March 2025, 19:14:07 UTC.
  await page.goto('https://www.instagram.com/reel/DGv5_hdADA5/');
  await page.waitForTimeout(2000);

  // ---- 1. videos wait for you: autoplay is stopped
  const w = await V(() => ({ paused: v.paused, t: v.currentTime }));
  ok(w.paused && w.t < 0.3, 'the video did not play by itself (videos wait for you): ' + JSON.stringify(w));

  // ---- 2. the bar shows only while the mouse is over the video
  ok(!(await shown()), 'no bar before the mouse is over the video');
  await page.mouse.move(530, 300); await page.waitForTimeout(300);
  ok(await shown(), 'the bar shows with the mouse over the video (under a see-through cover)');
  const pos = await V(() => { const r = document.querySelector('pageproof-vidbar').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); });
  ok(pos === '300,80,468,585', 'the bar sits exactly on the video: ' + pos);
  // ---- 2b. the post's publish date and time (Ben 2026-12-10), in this computer's time zone
  const st = await vstate('https://www.instagram.com/*');
  const want = await V(() => { const d = new Date(Date.UTC(2025, 2, 3, 19, 14, 7, 123)); return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }); });
  ok(st && st.posted === want && /Instagram post code/.test(st.why), 'the panel shows when the post went up, read from the post code: ' + JSON.stringify(st));
  P.top = 80 + 585 / 2 - st.height / 2;
  await page.screenshot({ path: path.join(require('os').tmpdir(), 'vidbar.png'), clip: { x: 0, y: 80, width: 800, height: 585 } });

  // ---- 3. keys: Space plays, a full stop steps one frame (and pauses), 5 jumps to 50%
  await page.keyboard.press(' '); await page.waitForTimeout(900);
  const k1 = await V(() => ({ paused: v.paused, t: v.currentTime }));
  ok(!k1.paused && k1.t > 0.3, 'Space plays the video: ' + JSON.stringify(k1));
  const ig = await V(() => ({ clicks: igClicks, muted: v.muted }));
  // PageProof held this video back itself (videos wait for you), so Instagram still thinks it plays:
  // the first play is PageProof's own, with no press on Instagram's player (a press would "pause" it).
  ok(ig.clicks === 0 && ig.muted, 'the first play of a video PageProof held back is PageProof\'s own, and the sound is left to Instagram: ' + JSON.stringify(ig));
  const hit = await V(() => { const b = igmute.getBoundingClientRect(); return document.elementFromPoint(b.left + 14, b.top + 14).id; });
  ok(hit === 'igmute', 'Instagram\'s own mute button is not covered by the bar: ' + hit);
  // The panel sits in the empty space left of the video (Ben's pick, 2026-12-01): nothing of the video is covered.
  const side = await V(() => ({ out: document.elementFromPoint(150, 80 + 292).tagName, top: document.elementFromPoint(320, 100).id, mid: document.elementFromPoint(320, 80 + 292).id }));
  ok(side.out === 'PAGEPROOF-VIDBAR' && side.top === 'cover' && side.mid === 'cover', 'the panel sits left of the video and covers none of it: ' + JSON.stringify(side));
  // Our bar's own play / pause button (Ben 2026-12-01: it did nothing on Instagram).
  const igBtn = { x: P.left + 30, y: P.top + 109 };
  await page.mouse.move(igBtn.x, igBtn.y); await page.mouse.click(igBtn.x, igBtn.y); await page.waitForTimeout(1200);
  const ipa = await V(() => ({ paused: v.paused, wants: igWantsPlay }));
  ok(ipa.paused && !ipa.wants, 'on Instagram our bar\'s pause button pauses through Instagram\'s player: ' + JSON.stringify(ipa));
  await page.mouse.click(igBtn.x, igBtn.y); await page.waitForTimeout(1200);
  const ipl = await V(() => ({ paused: v.paused, wants: igWantsPlay }));
  ok(!ipl.paused && ipl.wants, 'on Instagram our bar\'s play button plays, and it keeps playing: ' + JSON.stringify(ipl));
  await page.mouse.move(530, 300);
  await page.keyboard.press('5'); await page.keyboard.press('.'); await page.waitForTimeout(400);
  const k2 = await V(() => ({ paused: v.paused, t: v.currentTime }));
  ok(k2.paused && k2.t > 2.95 && k2.t < 3.2, '5 jumps to the middle, a full stop pauses one frame on: ' + JSON.stringify(k2));
  await page.keyboard.press(','); await page.keyboard.press(','); await page.waitForTimeout(300);
  const k3 = await V(() => v.currentTime);
  ok(Math.abs(k3 - (k2.t - 2 / 30)) < 0.02, 'a comma steps one frame back each time: ' + k3.toFixed(3));
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(200);
  ok((await V(() => v.currentTime)) < 0.05, '← goes back 5 seconds (stops at 0)');
  // keys are left alone while typing a comment
  await page.click('#comment'); await page.mouse.move(530, 300); await page.keyboard.press('5'); await page.waitForTimeout(200);
  const typed = await V(() => ({ val: document.getElementById('comment').value, t: v.currentTime }));
  ok(typed.val === '5' && typed.t < 0.05, 'typing a comment is never taken as a video key: ' + JSON.stringify(typed));
  await page.mouse.click(30, 30);

  // ---- 4. the seek bar: a click in the middle of the line goes to the middle
  await page.mouse.move(530, 300); await page.waitForTimeout(200);
  await page.mouse.click(P.left + 118, P.top + 76); await page.waitForTimeout(300);
  const sk = await V(() => v.currentTime);
  ok(sk > 2.6 && sk < 3.4, 'clicking the middle of the seek bar goes to the middle: ' + sk.toFixed(2));

  // ---- 5. stop at the end: a looping video stops on its last frame
  await V(() => { v.currentTime = v.duration - 0.8; });
  await page.mouse.move(531, 300); await page.keyboard.press('k'); await page.waitForTimeout(2200);
  const e = await V(() => ({ paused: v.paused, t: v.currentTime, d: v.duration, loop: v.loop }));
  ok(e.paused && e.t > e.d - 0.4 && !e.loop, 'the video stops at the end instead of starting again: ' + JSON.stringify(e));

  // ---- 6. a capture is running: the bar is hidden, and it is never in the HTML backup
  await V(() => document.documentElement.appendChild(document.createElement('pageproof-progress')));
  await page.mouse.move(535, 310); await page.waitForTimeout(300);
  ok(!(await shown()), 'while PageProof captures, the bar is hidden');
  await V(() => document.querySelector('pageproof-progress').remove());
  await page.mouse.move(530, 300); await page.waitForTimeout(300);
  ok(await shown(), 'after the capture the bar comes back');
  const src = fs.readFileSync(path.join(__dirname, '../../extension/content.js'), 'utf8');
  ok(/querySelectorAll\('pageproof-vidbar/.test(src) && /__ppVid\.hold\(true\)/.test(src), 'the capture holds the bar and takes it out of the HTML copy');

  // ---- 7. Settings › General: the switches, and Video controls off means no bar
  const app = await ctx.newPage();
  await app.goto(url('app.html#settings')); await app.waitForTimeout(1500);
  const rows = await app.evaluate(() => ['sVid', 'sVidEnd', 'sVidWait', 'sVidKeys'].map(id => { const e = document.getElementById(id); return e ? e.checked : null; }));
  ok(rows.join() === 'true,true,true,true', 'Settings › General has the four video switches, all on: ' + rows.join());
  await app.evaluate(() => { const e = document.getElementById('sVid'); e.checked = false; e.dispatchEvent(new Event('change')); });
  await app.waitForTimeout(400);
  await page.bringToFront(); await page.mouse.move(10, 10); await page.mouse.move(530, 300); await page.waitForTimeout(400);
  ok(!(await shown()), 'with Video controls off, no bar shows');
  await app.evaluate(() => chrome.storage.local.set({ ppVideo: { on: true, end: true, wait: true, keys: true } }));

  // ---- 8. save a frame: Downloads › PageProof › Video frames, kept for Search this frame
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.instagram.com/*' }))[0].id);
  const dataUrl = await V(() => { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); return c.toDataURL('image/jpeg', 0.9); });
  const saved = await sw.evaluate(async ([id, d]) => {
    const tab = await chrome.tabs.get(id);
    let asked = '';
    const orig = chrome.downloads.download;
    chrome.downloads.download = o => { asked = o.filename; return orig.call(chrome.downloads, o); };
    const r = await saveVideoFrame({ dataUrl: d, name: 'instagram_reel_TESTCODE1_0m03s.jpg', page: 'https://www.instagram.com/reel/TESTCODE1/', at: '0:03.10' }, tab);
    chrome.downloads.download = orig;
    const keys = (await PP_DB.keys()).filter(k => String(k).startsWith('vframe-'));
    return { r, file: asked, keys };
  }, [tabId, dataUrl]);
  ok(saved.r.ok && /^PageProof\/Video frames\/instagram_reel_TESTCODE1_0m03s\.jpg$/.test(saved.file || '') && saved.keys.length === 1, 'Save this frame goes to Downloads › PageProof › Video frames with the post and time in the name: ' + JSON.stringify(saved));

  // ---- 9. Search this frame: New search opens with the frame added
  await app.goto(url('app.html#search?frame=' + encodeURIComponent(saved.keys[0]))); await app.waitForTimeout(3500);
  const draft = await app.evaluate(() => { const f = document.querySelector('#view iframe.tool'); try { return (f.contentDocument.body.innerText.match(/instagram_reel_TESTCODE1[^\n]*/g) || []).length; } catch (e) { return 'no frame: ' + e.message; } });
  ok(draft >= 1, 'Search this frame opens New search with the frame in it: ' + JSON.stringify(draft));

  // ---- Facebook Reels, in a window with no room left of the video: the panel sits just inside the
  // video's left edge, clear of Facebook's top-left mute; play goes through Facebook's own player.
  await ctx.route('https://www.facebook.com/**', r => {
    const u = r.request().url();
    if (u.endsWith('/clip.webm')) return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes' }, body: CLIP });
    r.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><html><body style="margin:0;background:#fff">
      <div style="height:80px">header</div>
      <div style="position:relative;width:468px;height:585px;margin-left:100px">
        <video id="v" src="https://www.facebook.com/clip.webm" muted playsinline style="width:468px;height:585px;object-fit:cover;display:block"></video>
        <div id="cover" style="position:absolute;inset:0"></div>
        <button id="fbmute" style="position:absolute;left:12px;top:12px;width:28px;height:28px;border-radius:50%">M</button></div>
      <script>
        window.fbClicks = 0; window.fbWantsPlay = false;
        // Like Facebook: a press toggles, a lone click does nothing, and the page starts a video it
        // thinks should play again if something else paused it.
        let down = false;
        cover.addEventListener('pointerdown', () => { down = true; });
        cover.addEventListener('pointerup', () => { if (!down) return; down = false; fbClicks++; fbWantsPlay = v.paused; if (fbWantsPlay) v.play(); else v.pause(); });
        v.addEventListener('play', () => { if (!fbWantsPlay && fbClicks) setTimeout(() => v.pause(), 50); });
        v.addEventListener('pause', () => { if (fbWantsPlay && !v.ended) setTimeout(() => v.play(), 50); });
      </script><script type="application/json">{"video":{"id":"123456789","creation_time":1733850000,"owner":"x"}}</script></body></html>` });
  });
  const fb = await ctx.newPage();
  await fb.goto('https://www.facebook.com/reel/987654321/');
  await fb.waitForTimeout(1500);
  await fb.mouse.move(330, 300); await fb.waitForTimeout(400);
  const fnone = await vstate('https://www.facebook.com/*');
  ok(fnone && fnone.posted === 'Not found', 'a reel whose date the page doesn\'t hold says Not found (never a guess): ' + JSON.stringify(fnone && fnone.posted));
  await fb.goto('https://www.facebook.com/reel/123456789/');
  await fb.waitForTimeout(1500);
  await fb.mouse.move(10, 10); await fb.mouse.move(330, 300); await fb.waitForTimeout(400);
  const fst = await vstate('https://www.facebook.com/*');
  const fwant = await fb.evaluate(() => { const d = new Date(1733850000 * 1000); return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }); });
  ok(fst && fst.posted === fwant && /creation_time/.test(fst.why), 'on a Facebook Reel the date comes from Facebook\'s own post data: ' + JSON.stringify(fst));
  const fhit = await fb.evaluate(() => { const b = fbmute.getBoundingClientRect(); return document.elementFromPoint(b.left + 14, b.top + 14).id; });
  ok(fhit === 'fbmute', 'Facebook\'s own mute button (top left) is not covered by the bar: ' + fhit);
  const fin = await fb.evaluate(() => ({ edge: document.elementFromPoint(130, 80 + 292).tagName, bottom: document.elementFromPoint(330, 80 + 585 - 20).id }));
  ok(fin.edge === 'PAGEPROOF-VIDBAR' && fin.bottom === 'cover', 'with no room beside it, the panel sits just inside the video\'s left edge: ' + JSON.stringify(fin));
  await fb.keyboard.press(' '); await fb.waitForTimeout(900);
  const fp = await fb.evaluate(() => ({ paused: v.paused, clicks: fbClicks }));
  ok(!fp.paused && fp.clicks === 1, 'on a Facebook Reel, play goes through Facebook\'s own player and keeps playing: ' + JSON.stringify(fp));
  // Our bar's own buttons (Ben: play and pause on the bar did nothing / pause did nothing).
  const fbBtn = async () => ({ x: 100 + 10 + 30, y: 80 + 585 / 2 - fst.height / 2 + 109 });
  let bp = await fbBtn(); await fb.mouse.move(bp.x, bp.y); await fb.mouse.click(bp.x, bp.y); await fb.waitForTimeout(1200);
  const fpa = await fb.evaluate(() => ({ paused: v.paused, wants: fbWantsPlay }));
  ok(fpa.paused && !fpa.wants, 'on Facebook our bar\'s pause button pauses, and it stays paused: ' + JSON.stringify(fpa));
  await fb.mouse.click(bp.x, bp.y); await fb.waitForTimeout(1200);
  const fpl = await fb.evaluate(() => ({ paused: v.paused, wants: fbWantsPlay }));
  ok(!fpl.paused && fpl.wants, 'on Facebook our bar\'s play button plays, and it keeps playing: ' + JSON.stringify(fpl));
  await fb.close();

  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
