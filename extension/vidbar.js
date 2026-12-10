// Video controls on Instagram and Facebook Reels (picks, 2026-11-30). Instagram hides the
// normal video buttons, so you can't drag to a moment, step back, or stop on the exact frame
// where a client's photo shows. This puts PageProof's own bar over the video your mouse is on:
// play / pause, a seek bar, one frame back / on, the time, speed, stop at the end, save
// this frame as a JPG and copy the time with the link. Keyboard keys work while the mouse is over
// a video. Videos can wait for you instead of playing by themselves.
//
// Rules:
//  - The bar lives in its own element outside the page (a closed shadow under <html>), so the
//    website's own code never sees or changes it, and nothing of Instagram's is moved or changed.
//  - It is never in your evidence: hidden the moment a capture starts (content.js holds it, and it
//    also hides itself while PageProof's capture card is on the page), and taken out of the HTML
//    backup.
//  - It only plays the video in your own browser. Nothing is liked, posted or sent.
// The panel also shows when the post went up (2026-12-10, Ben): read with postdate.js from the
// post code in the link (Instagram), the post's own data on the page (Facebook, signed in) or the
// date the post shows, in this computer's time zone. "Not found" when nothing says, never a guess.
// Settings › General › Videos (ppVideo: { on, end, wait, keys }), all on unless switched off.
(() => {
  if (window.__ppVid) return;
  const api = globalThis.browser || globalThis.chrome;
  const host = location.hostname;
  const IG = /(^|\.)instagram\.com$/i.test(host), FB = /(^|\.)facebook\.com$/i.test(host);
  if (!IG && !FB) return;

  const set = { on: true, end: true, wait: true, keys: true };
  let mem = null;              // remembered speed: { rate }. Sound is left to Instagram's own mute button (two mute states disagreed, 2026-12-01)
  let hold = false;            // a capture is running: never show the bar
  let cur = null;              // the video the bar is on
  let mx = -1, my = -1;        // where the mouse is
  let lastMove = 0, raf = 0, dragging = false, menuOpen = false, keysOpen = false;
  const FPS = 30;              // one frame back / on: Instagram and Facebook videos are 30 frames a second (a few are 25 or 24)

  try {
    api.storage.local.get(['ppVideo', 'ppVidMem']).then(r => { Object.assign(set, r.ppVideo || {}); mem = r.ppVidMem || null; if (!set.on) hide(); }).catch(() => {});
    api.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local') return;
      if (ch.ppVideo) { Object.assign(set, { on: true, end: true, wait: true, keys: true }, ch.ppVideo.newValue || {}); if (!set.on) hide(); else draw(); }
      if (ch.ppVidMem) mem = ch.ppVidMem.newValue || null;
    });
  } catch (e) { /* extension reloaded */ }

  // Facebook: only Reels (they hide the seek bar too). Normal Facebook videos keep Facebook's own bar.
  const wanted = v => {
    if (!set.on || hold || !v || !v.isConnected) return false;
    if (FB && !/^\/(reel|reels)\//.test(location.pathname)) return false;
    const r = v.getBoundingClientRect();
    return r.width >= 160 && r.height >= 120;
  };
  const capturing = () => hold || !!document.querySelector('pageproof-progress');

  // ---------------------------------------------------------------- the bar
  const el = document.createElement('pageproof-vidbar');
  el.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483646;pointer-events:none;display:none';
  const root = el.attachShadow({ mode: 'closed' });
  const P = {
    play: '<path d="M7 4.5v15l13-7.5z"/>', pause: '<path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/>',
    fb: '<path d="M5 5h2.5v14H5zM19 5v14L9 12z"/>', ff: '<path d="M16.5 5H19v14h-2.5zM5 5v14l10-7z"/>',
    cam: '<path d="M8.5 4h7l1.5 2.5H21V19H3V6.5h4zM12 8.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/>',
    clock: '<path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 2a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM11 7h2v5.2l3.5 2-1 1.7L11 13.4z"/>',
    loop: '<path d="M6 8h10V5l4 4-4 4v-3H8v3H6zM18 16H8v3l-4-4 4-4v3h8v-3h2z"/>',
    noloop: '<path d="M6 8h10V5l4 4-4 4v-3H8v3H6zM18 16H8v3l-4-4 4-4v3h8v-3h2z" opacity=".45"/><path d="M4 3.5l17 17-1.4 1.4-17-17z"/>',
    key: '<path d="M2.5 6.5h19v11h-19zm2 2v7h15v-7zM6 10h2v2H6zm3 0h2v2H9zm3 0h2v2h-2zm3 0h2v2h-2zM8 13h8v1.5H8z"/>',
  };
  const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
  root.innerHTML = `<style>
    :host{all:initial}
    .box{position:absolute;inset:0;font:13px/1 system-ui,"Segoe UI",Arial,sans-serif;color:#fff;opacity:1;transition:opacity .25s}
    .box.fade{opacity:0}
    /* The panel sits in the empty space LEFT of the video, so it never covers anything of
       Instagram's or Facebook's (Ben's pick 1, 2026-12-01). With no room there, just inside the
       video's left edge. */
    .bar{position:absolute;right:calc(100% + 12px);top:50%;transform:translateY(-50%);width:236px;box-sizing:border-box;padding:12px 14px 14px;border-radius:14px;background:rgba(24,26,32,.96);border:1.5px solid #2563EB;box-shadow:0 6px 24px rgba(0,0,0,.45);display:grid;gap:10px;pointer-events:auto}
    .in .bar{right:auto;left:10px}
    .hd{display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px}
    .seek{position:relative;height:16px;display:flex;align-items:center;cursor:pointer;touch-action:none}
    .tr{position:absolute;left:0;right:0;height:4px;border-radius:2px;background:rgba(255,255,255,.3)}
    .bf{position:absolute;left:0;height:4px;border-radius:2px;background:rgba(255,255,255,.45)}
    .pl{position:absolute;left:0;height:4px;border-radius:2px;background:#2563EB}
    .kn{position:absolute;width:13px;height:13px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px rgba(37,99,235,.55);transform:translateX(-50%)}
    .tip{position:absolute;bottom:18px;transform:translateX(-50%);background:rgba(0,0,0,.85);border-radius:4px;padding:3px 6px;font-size:12px;white-space:nowrap;display:none;font-variant-numeric:tabular-nums}
    .seek:hover .tip,.seek.drag .tip{display:block}
    .row{display:flex;align-items:center;justify-content:space-between;min-width:0}
    button{all:unset;box-sizing:border-box;width:30px;height:30px;border-radius:6px;display:grid;place-items:center;flex:none;cursor:pointer;color:#fff}
    button:hover,button:focus-visible{background:rgba(255,255,255,.16)}
    button:focus-visible{outline:2px solid #60A5FA}
    button svg{width:18px;height:18px;fill:#fff}
    .spd{width:auto;padding:0 7px;font-weight:600;font-size:13px}
    .t{font:15px/1 ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums;white-space:nowrap}
    .sh{width:20px;height:20px;flex:none}
    .menu{position:absolute;right:14px;top:calc(100% + 6px);background:rgba(20,22,28,.95);border-radius:8px;padding:6px;display:grid;gap:2px;min-width:96px;pointer-events:auto}
    .menu button{width:100%;justify-content:start;padding:6px 10px;height:auto;display:block;font-size:13px}
    .menu button.on{background:#2563EB}
    .keys{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);background:rgba(20,22,28,.94);border-radius:12px;padding:14px 16px;display:grid;grid-template-columns:auto 1fr;gap:7px 14px;width:280px;max-width:calc(100% - 24px);box-sizing:border-box;pointer-events:auto;line-height:1.3}
    .keys b{grid-column:1/-1;font-size:14px}
    .keys span:nth-child(even){font:12px ui-monospace,Consolas,monospace;background:rgba(255,255,255,.14);border-radius:4px;padding:2px 6px;justify-self:start;white-space:nowrap}
    .pd{display:grid;gap:3px;border-top:1px solid rgba(255,255,255,.14);padding-top:9px;line-height:1.3}
    .pd .pk{font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#93C5FD}
    .pd .pv{font-size:13px;font-variant-numeric:tabular-nums}
    .pd .pv.none{color:rgba(255,255,255,.6)}
    .pd .pv.warn{color:#FCD34D}
    [hidden]{display:none!important}
  </style>
  <div class="box">
    <div class="keys" hidden><b>Video keys (mouse over the video)</b><span>Space / K</span><span>Play or pause</span><span>← →</span><span>Back / on 5 seconds</span><span>, .</span><span>One frame back / on</span><span>0 – 9</span><span>Jump to 0% – 90%</span><span>?</span><span>Show or hide this card</span></div>
    <div class="bar">
      <div class="hd"><svg class="sh" viewBox="0 0 64 64" aria-label="PageProof"><path d="M32 .5 61 10.5v20C61 48.5 48.5 59 32 63.5 15.5 59 3 48.5 3 30.5v-20z" fill="#3B82F6"/><path d="M14 44 26 30l7 8 5-5 12 11z" fill="#fff"/></svg>Video controls</div>
      <span class="t"></span>
      <div class="seek" title="Drag or click to go to a moment"><div class="tr"></div><div class="bf"></div><div class="pl"></div><div class="kn"></div><div class="tip"></div></div>
      <div class="row">
        <button data-a="play" class="pp" title="Play or pause (Space)">${svg('play')}</button>
        <button data-a="back" title="One frame back (,)">${svg('fb')}</button>
        <button data-a="on" title="One frame on (.)">${svg('ff')}</button>
        <button data-a="copy" class="cp" title="Copy the time and the link">${svg('clock')}</button>
      </div>
      <div class="row">
        <button data-a="frame" title="Save this frame as a JPG">${svg('cam')}</button>
        <button data-a="loop" class="ld" title=""></button>
        <button data-a="speed" class="spd" title="Speed"></button>
        <button data-a="keys" class="ld" title="Keyboard keys (?)">${svg('key')}</button>
      </div>
      <div class="pd" title=""><span class="pk">Posted</span><span class="pv none">Looking…</span></div>
      <div class="menu" hidden>${[2, 1.5, 1, 0.5, 0.25].map(r => `<button data-rate="${r}">${r}×</button>`).join('')}</div>
    </div>
  </div>`;
  const $ = s => root.querySelector(s);
  const box = $('.box'), seek = $('.seek'), tip = $('.tip');

  const fmt = (s, exact) => {
    if (!isFinite(s)) return '0:00';
    const m = Math.floor(s / 60), x = s - m * 60;
    return m + ':' + String(Math.floor(x)).padStart(2, '0') + (exact ? '.' + String(Math.floor((x % 1) * 100)).padStart(2, '0') : '');
  };

  function place() {
    if (!cur) return;
    const r = cur.getBoundingClientRect();
    el.style.left = r.left + 'px'; el.style.top = r.top + 'px'; el.style.width = r.width + 'px'; el.style.height = r.height + 'px';
    // Room for the panel left of the video? If not, it sits just inside the video's left edge.
    box.classList.toggle('in', r.left < 236 + 12 + 8);
  }
  function draw() {
    if (!cur) return;
    const v = cur, d = v.duration, t = v.currentTime;
    const pct = isFinite(d) && d > 0 ? Math.min(100, t / d * 100) : 0;
    $('.pl').style.width = pct + '%'; $('.kn').style.left = pct + '%';
    let buf = 0;
    try { for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= t) buf = Math.max(buf, v.buffered.end(i)); } catch (e) { /* none yet */ }
    $('.bf').style.width = (isFinite(d) && d > 0 ? Math.min(100, buf / d * 100) : 0) + '%';
    $('.t').textContent = fmt(t, v.paused) + ' / ' + fmt(d);
    for (const b of root.querySelectorAll('[data-a="play"]')) { b.innerHTML = svg(v.paused ? 'play' : 'pause'); b.title = v.paused ? 'Play (Space)' : 'Pause (Space)'; }
    const lb = $('[data-a="loop"]');
    lb.innerHTML = svg(set.end ? 'noloop' : 'loop');
    lb.title = set.end ? 'Stops at the end. Click to play again and again like Instagram does' : 'Plays again and again. Click to stop at the end';
    $('.spd').textContent = (Math.round(v.playbackRate * 100) / 100) + '×';
    root.querySelectorAll('.menu button').forEach(b => b.classList.toggle('on', +b.dataset.rate === v.playbackRate));
    $('.menu').hidden = !menuOpen; $('.keys').hidden = !keysOpen;
  }
  function show(v) {
    if (!wanted(v) || capturing()) return hide();
    if (cur !== v) { cur = v; menuOpen = false; keysOpen = false; }
    if (!el.isConnected) document.documentElement.appendChild(el);
    el.style.display = 'block';
    place(); draw(); posted();
    if (!raf) raf = requestAnimationFrame(loop);
  }
  // The mouse is on the panel (or the small gap between it and the video): keep it open.
  function overPanel() {
    if (!cur || el.style.display !== 'block') return false;
    const b = $('.bar').getBoundingClientRect();
    return mx >= b.left && mx <= b.right + 14 && my >= b.top && my <= b.bottom;
  }
  function hide() {
    el.style.display = 'none';
    cur = null; menuOpen = false; keysOpen = false;
    if (raf) cancelAnimationFrame(raf); raf = 0;
  }
  // While the bar is on screen: follow the video as the page scrolls, keep the time moving, fade
  // after 2 seconds without the mouse moving (not while paused, dragging or a menu is open).
  function loop() {
    raf = 0;
    if (!cur) return;
    if (capturing() || !cur.isConnected) return hide();
    const r = cur.getBoundingClientRect();
    const inside = (mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom) || overPanel();
    if (!inside && !dragging && !menuOpen && !keysOpen) return hide();
    place(); draw();
    const idle = Date.now() - lastMove > 2000 && !cur.paused && !dragging && !menuOpen && !keysOpen;
    box.classList.toggle('fade', idle);
    raf = requestAnimationFrame(loop);
  }
  // Which video is under the mouse? (Instagram puts see-through covers over its videos, so the
  // mouse is never on the video itself.)
  function videoAt(x, y) {
    let best = null;
    for (const v of document.querySelectorAll('video')) {
      const r = v.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom || r.width < 160 || r.height < 120) continue;
      const cs = getComputedStyle(v);
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
      if (!best || r.width * r.height < best.a) best = { v, a: r.width * r.height };
    }
    return best && best.v;
  }
  let moveQueued = false;
  addEventListener('mousemove', e => {
    mx = e.clientX; my = e.clientY; lastMove = Date.now();
    if (moveQueued || !set.on) return;
    moveQueued = true;
    requestAnimationFrame(() => {
      moveQueued = false;
      if (dragging) return;
      const v = videoAt(mx, my);
      if (cur && overPanel()) return;
      if (v) show(v); else if (cur && !menuOpen && !keysOpen) hide();
    });
  }, { capture: true, passive: true });

  // ---------------------------------------------------------------- playing (yours, or the page's)
  // Every play you ask for (our buttons, keys, or a click on the video) is allowed. "Videos wait
  // for you" stops plays nobody asked for: autoplay when a post scrolls into view or a Reel opens.
  let touch = { t: 0, x: -1, y: -1 };
  const youAsked = v => {
    if (Date.now() - (v.__ppGo || 0) < 1500) return true;
    if (Date.now() - touch.t > 1500) return false;
    const r = v.getBoundingClientRect();
    return touch.x >= r.left && touch.x <= r.right && touch.y >= r.top && touch.y <= r.bottom;
  };
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, e => { if (e.isTrusted) touch = { t: Date.now(), x: e.clientX != null ? e.clientX : mx, y: e.clientY != null ? e.clientY : my }; }, true);
  function play(v) { v.__ppGo = Date.now(); v.__ppOk = true; v.__ppEnded = 0; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
  // Play / pause goes through Instagram's own player on a Reel (a click on the video plays or
  // pauses it there), so Instagram's own play button and ours always agree. Before (4.96), PageProof
  // played the video itself, Instagram still thought it was paused and stopped it again, so only
  // Instagram's own button worked (2026-12-01). If the page doesn't react, PageProof does it.
  function pageCover(v) {
    const r = v.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (const n of document.elementsFromPoint(x, y)) {
      if (n === el || /^PAGEPROOF-/.test(n.tagName)) continue;
      return n === document.body || n === document.documentElement ? null : n;
    }
    return null;
  }
  // A real press, the way a mouse makes one: Instagram and Facebook listen for the pointer going
  // down and up on their player, not only for a click, so a lone click did nothing there (4.99.4,
  // Ben 2026-12-01: our play/pause did nothing on Instagram, pause did nothing on Facebook).
  function press(n, v) {
    const r = v.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, detail: 1 };
    const pe = (t, buttons) => { try { n.dispatchEvent(new PointerEvent(t, { ...o, buttons, pointerId: 1, pointerType: 'mouse', isPrimary: true })); } catch (e) { /* old browser */ } };
    const me = (t, buttons) => n.dispatchEvent(new MouseEvent(t, { ...o, buttons }));
    pe('pointerover', 0); pe('pointerenter', 0); me('mouseover', 0);
    pe('pointerdown', 1); me('mousedown', 1);
    pe('pointerup', 0); me('mouseup', 0);
    me('click', 0);
  }
  // What you asked for sticks: if the page undoes it straight away (plays a video you paused, or
  // pauses one you played), PageProof puts it back, a few times at most, until you touch the video.
  function want(v, play) { v.__ppWant = { play, t: Date.now(), n: 0 }; }
  function keep(v) {
    const w = v.__ppWant; if (!w) return;
    if (v.ended || Date.now() - w.t > 2500 || touch.t > w.t || w.n >= 4) { v.__ppWant = null; return; }
    const playing = !v.paused && !v.ended;
    if (playing === w.play) return;
    w.n++;
    setTimeout(() => { if (v.__ppWant !== w) return; if (w.play) play(v); else v.pause(); if (cur === v) draw(); }, 0);
  }
  document.addEventListener('play', e => { if (e.target instanceof HTMLVideoElement) keep(e.target); }, true);
  document.addEventListener('pause', e => { if (e.target instanceof HTMLVideoElement) keep(e.target); }, true);
  // v.__ppOwn: PageProof paused this video by itself (videos wait for you, stop at the end, or the
  // site didn't answer a press), so the site still thinks it is playing. Pressing the site's player
  // then "pauses" a paused video and nothing seems to happen (tested on real Reels in Edge,
  // 2026-12-01). So in that case PageProof plays it directly, which puts the site and the video
  // back in step.
  function toggle(v) {
    const wantPlay = v.paused || v.ended;
    if (wantPlay && (v.ended || (set.end && v.duration - v.currentTime < 0.1))) v.currentTime = 0;
    if (wantPlay) { v.__ppGo = Date.now(); v.__ppOk = true; v.__ppEnded = 0; }
    const draw2 = () => { if (cur === v) draw(); };
    const direct = () => { if (wantPlay) play(v); else v.pause(); want(v, wantPlay); draw2(); };
    if (wantPlay && v.__ppOwn) { v.__ppOwn = false; return direct(); }
    const reel = /^\/(reel|reels)\//.test(location.pathname);
    const n = reel || IG ? pageCover(v) : null;
    if (!n) return direct();
    // Press the site's own player ONCE, then wait (up to 1 second) for the video to really play or
    // pause. Pressing twice on a slow page made the two presses cancel out.
    let over = false;
    const ev = wantPlay ? 'playing' : 'pause';
    const ok = () => { if (over) return; over = true; clearTimeout(t); v.removeEventListener(ev, ok); want(v, wantPlay); draw2(); };
    v.addEventListener(ev, ok);
    const t = setTimeout(() => {
      if (over) return; over = true; v.removeEventListener(ev, ok);
      if ((v.paused || v.ended) === wantPlay) { if (!wantPlay) v.__ppOwn = true; direct(); } else { want(v, wantPlay); draw2(); }
    }, 1000);
    press(n, v);
  }
  const sizable = v => v.getBoundingClientRect().width >= 160;

  // Media events don't bubble, but they do pass through the page on the way in, so one listener
  // here sees every video on the page, including ones added later.
  document.addEventListener('play', e => {
    const v = e.target;
    if (!(v instanceof HTMLVideoElement) || !set.on || hold) return;
    if (FB && !/^\/(reel|reels)\//.test(location.pathname)) return;
    const asked = youAsked(v);
    if (asked) { v.__ppOk = true; v.__ppEnded = 0; }
    // Stopped at the end: the page starting it again by itself is stopped again.
    if (set.end && v.__ppEnded && !asked && Date.now() - v.__ppEnded < 4000) { v.__ppWant = null; v.__ppOwn = true; v.pause(); if (isFinite(v.duration)) v.currentTime = Math.max(0, v.duration - 0.05); return; }
    if (set.wait && !asked && !v.__ppOk && sizable(v)) { v.__ppOwn = true; v.pause(); return; }
    // Your sound and speed, carried from the last video.
    if (mem) {
      try {
        if (mem.rate) v.playbackRate = mem.rate;
      } catch (err) { /* the page refused */ }
    }
  }, true);
  // Stop at the end: Instagram plays its videos round and round (sometimes with loop, sometimes by
  // jumping back to the start itself). Either way the video now stops on its last frame.
  document.addEventListener('timeupdate', e => {
    const v = e.target;
    if (!(v instanceof HTMLVideoElement)) return;
    if (set.on && set.end && !hold) {
      if (v.loop) v.loop = false;
      const d = v.duration, last = v.__ppLast || 0;
      if (isFinite(d) && d > 1 && last > d - 0.6 && v.currentTime < 0.6 && !v.__ppSeek && !youAsked(v)) {
        v.__ppWant = null; v.__ppOwn = true; v.pause(); v.currentTime = Math.max(0, d - 0.05); v.__ppEnded = Date.now();
      }
    }
    v.__ppLast = v.currentTime; v.__ppSeek = false;
  }, true);
  document.addEventListener('ended', e => { const v = e.target; if (v instanceof HTMLVideoElement && set.on && set.end) v.__ppEnded = Date.now(); }, true);

  function remember(v) {
    mem = { rate: v.playbackRate };
    try { api.storage.local.set({ ppVidMem: mem }); } catch (e) { /* extension reloaded */ }
  }
  function seekTo(v, t) {
    if (!isFinite(v.duration)) return;
    v.__ppSeek = true; v.__ppEnded = 0;
    v.currentTime = Math.max(0, Math.min(v.duration - 0.01, t));
  }
  function step(v, n) { v.pause(); seekTo(v, v.currentTime + n / FPS); }

  // ---------------------------------------------------------------- the post and its link
  // The post's own address: the page's (a post or Reel page), or the link inside the same post.
  function postLink(v) {
    const own = /^\/(p|reel|reels|tv)\/[\w-]+/.exec(location.pathname) || (FB && /^\/(reel|reels)\/\d+/.exec(location.pathname));
    if (own) return location.origin + own[0].replace(/^\/reels\//, '/reel/') + '/';
    for (let n = v.parentElement; n && n !== document.body; n = n.parentElement) {
      const a = n.querySelector('a[href*="/p/"], a[href*="/reel/"]');
      if (a) { const m = /\/(p|reel)\/[\w-]+/.exec(a.getAttribute('href')); if (m) return location.origin + m[0] + '/'; }
      if (n.tagName === 'ARTICLE') break;
    }
    return location.href;
  }
  // ---------------------------------------------------------------- when the post went up
  // From the post code in the link (Instagram: exact to the second), the post's own data on this
  // page (Facebook sends it to a signed-in browser), and the date the post shows (<time>). When two
  // of these are more than a day apart nothing is shown as THE date (postdate.js combine).
  const PD = globalThis.PP_POSTDATE;
  const pageRead = new Map();   // page address -> { found, tries } (reading the page's data is done a few times at most)
  let pdLink = '', pdText = '';
  const ownPost = () => /^\/(p|reel|reels|tv)\/[\w-]+/.test(location.pathname);
  function readPage() {
    const k = location.href;
    let p = pageRead.get(k);
    if (!p) { p = { found: [], tries: 0, at: 0 }; pageRead.set(k, p); }
    // Facebook fills in its data a moment after the page opens: try again after 3 and 8 seconds.
    if (p.tries < 3 && Date.now() - p.at > (p.tries === 1 ? 3000 : 5000) && !p.found.some(f => f.from !== 'link')) {
      p.tries++; p.at = Date.now();
      try { p.found = PD.readHere({}).found || []; } catch (e) { /* none */ }
      if (p.tries < 3) setTimeout(() => { pdLink = ''; if (cur) posted(); }, p.tries === 1 ? 3100 : 5100);
    }
    return p.found;
  }
  function postDateOf(v) {
    if (!PD) return null;
    const link = postLink(v), s = [];
    const l = PD.fromLink(link); if (l) s.push(l);
    if (ownPost()) for (const f of readPage()) s.push(f);
    else {
      // A post in the feed: the date Instagram shows on that post (<time datetime="...">).
      try {
        const art = v.closest('article');
        const tm = art && art.querySelector('time[datetime]');
        const ms = tm ? Date.parse(tm.getAttribute('datetime')) : NaN;
        if (isFinite(ms)) s.push({ ms, from: 'shown', how: 'the date shown on the post (' + tm.getAttribute('datetime').slice(0, 30) + ')' });
      } catch (e) { /* none */ }
    }
    return PD.combine(s);
  }
  // Words for the panel (and for a saved frame and Copy): "March 3, 2025, 2:14:07 PM EST".
  function postedText(r) {
    if (!r) return '';
    if (r.ms != null) return PD.long(r.ms, r.day);
    return '';
  }
  function posted() {
    if (!cur) return;
    const link = postLink(cur) + '|' + location.href;
    if (link === pdLink) return;
    pdLink = link;
    const r = postDateOf(cur), pv = $('.pv'), pd = $('.pd');
    pdText = postedText(r);
    pv.classList.toggle('none', !pdText && !(r && r.disagree));
    pv.classList.toggle('warn', !!(r && r.disagree));
    if (pdText) { pv.textContent = pdText; pd.title = 'Read from ' + r.how + (r.ways > 1 ? ', and ' + (r.ways - 1) + ' more place' + (r.ways > 2 ? 's' : '') + ' agree' : '') + '. Shown in this computer\'s time zone.'; }
    else if (r && r.disagree) { pv.textContent = 'Dates disagree, check the post'; pd.title = r.sources.map(x => PD.long(x.ms, x.day) + ' from ' + x.how).join('\n'); }
    else { pv.textContent = 'Not found'; pd.title = FB ? 'Facebook only sends the date to a signed-in browser. Open the reel on its own page (or reload it) and look again.' : 'This post\'s link and page don\'t say when it went up.'; }
  }

  function copyText(text) {
    let ok = false;
    try { navigator.clipboard.writeText(text); ok = true; } catch (e) { /* older way below */ }
    if (!ok && window.__ppRC && window.__ppRC.copy) ok = window.__ppRC.copy(text);
    return ok;
  }
  function note(o) { if (window.__ppRC && window.__ppRC.toast) window.__ppRC.toast(o); }
  // "1m05s" for file names, "1:05" to read.
  const fileTime = s => Math.floor(s / 60) + 'm' + String(Math.floor(s % 60)).padStart(2, '0') + 's';

  // Save this frame: drawn straight from the video when the site allows it, otherwise PageProof
  // takes a picture of the video on screen (with the bar hidden first).
  async function saveFrame(v) {
    v.pause();
    const link = postLink(v), at = v.currentTime;
    const code = (/\/(p|reel|reels|tv)\/([\w-]+)/.exec(link) || [])[2] || '';
    const name = (IG ? 'instagram' : 'facebook') + '_' + (/\/p\//.test(link) ? 'post' : 'reel') + (code ? '_' + code : '') + '_' + fileTime(at) + '.jpg';
    let dataUrl = '';
    try {
      const c = document.createElement('canvas');
      c.width = v.videoWidth; c.height = v.videoHeight;
      if (c.width && c.height) { c.getContext('2d').drawImage(v, 0, 0); dataUrl = c.toDataURL('image/jpeg', 0.92); }
    } catch (e) { dataUrl = ''; /* the site's video can't be read: take it from the screen */ }
    let rect = null;
    if (!dataUrl) {
      el.style.display = 'none';
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const b = v.getBoundingClientRect();
      rect = { x: Math.max(0, b.left), y: Math.max(0, b.top), w: Math.min(innerWidth, b.right) - Math.max(0, b.left), h: Math.min(innerHeight, b.bottom) - Math.max(0, b.top), dpr: devicePixelRatio || 1 };
    }
    try {
      await api.runtime.sendMessage({ type: 'vidFrame', dataUrl, rect, name, page: link, at: fmt(at, true), posted: pdText });
    } catch (e) {
      note({ kind: 'bad', title: 'Could not save the frame', lines: ['Reload this page (F5) once, then try again.'] });
    }
    if (cur === v) el.style.display = 'block';
  }

  // ---------------------------------------------------------------- clicks on the bar
  function act(a, b) {
    const v = cur; if (!v) return;
    if (a === 'play') toggle(v);
    else if (a === 'back') step(v, -1);
    else if (a === 'on') step(v, 1);
    else if (a === 'speed') { menuOpen = !menuOpen; keysOpen = false; }
    else if (a === 'keys') { keysOpen = !keysOpen; menuOpen = false; }
    else if (a === 'loop') { set.end = !set.end; try { api.storage.local.set({ ppVideo: { ...set } }); } catch (e) { /* reloaded */ } if (!set.end) v.__ppEnded = 0; }
    else if (a === 'copy') {
      const text = fmt(v.currentTime) + ' into ' + postLink(v) + (pdText ? ' (posted ' + pdText + ')' : '');
      const ok = copyText(text);
      note({ kind: ok ? 'ok' : 'bad', title: ok ? '✓ Copied' : 'Could not copy', lines: [text], links: ok ? [] : [{ label: 'Copy again', copy: text }] });
    }
    else if (a === 'frame') saveFrame(v);
    draw();
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    if (b.dataset.rate) { cur.playbackRate = +b.dataset.rate; menuOpen = false; remember(cur); draw(); return; }
    act(b.dataset.a, b);
  });
  // Clicks on the bar never reach Instagram (it would pause or open the post).
  for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) root.addEventListener(t, e => e.stopPropagation());

  // The seek bar: click anywhere on the line, or drag.
  const frac = x => { const r = seek.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)); };
  seek.addEventListener('pointermove', e => { if (cur && isFinite(cur.duration)) { const f = frac(e.clientX); tip.textContent = fmt(f * cur.duration); tip.style.left = f * 100 + '%'; } });
  seek.addEventListener('pointerdown', e => {
    if (!cur || e.button !== 0) return;
    e.preventDefault();
    dragging = true; seek.classList.add('drag');
    const v = cur, wasPlaying = !v.paused;
    if (wasPlaying) v.pause();
    const go = ev => { const f = frac(ev.clientX); seekTo(v, f * v.duration); tip.textContent = fmt(f * v.duration); tip.style.left = f * 100 + '%'; draw(); };
    go(e);
    try { seek.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ }
    const up = () => { dragging = false; seek.classList.remove('drag'); seek.removeEventListener('pointermove', go); seek.removeEventListener('pointerup', up); seek.removeEventListener('pointercancel', up); if (wasPlaying) play(v); };
    seek.addEventListener('pointermove', go); seek.addEventListener('pointerup', up); seek.addEventListener('pointercancel', up);
  });

  // ---------------------------------------------------------------- keyboard keys
  // Only while the mouse is over a video, and never while you type (comments, search, messages).
  addEventListener('keydown', e => {
    if (!set.on || !set.keys || !cur || hold || e.ctrlKey || e.altKey || e.metaKey || !e.isTrusted) return;
    const t = e.composedPath()[0] || e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || (t.closest && t.closest('[contenteditable="true"],[role="textbox"]')))) return;
    const v = cur, k = e.key;
    let done = true;
    if (k === ' ' || k === 'k' || k === 'K') toggle(v);
    else if (k === 'ArrowLeft') seekTo(v, v.currentTime - 5);
    else if (k === 'ArrowRight') seekTo(v, v.currentTime + 5);
    else if (k === ',' || k === '<') step(v, -1);
    else if (k === '.' || k === '>') step(v, 1);
    else if (/^[0-9]$/.test(k)) seekTo(v, v.duration * (+k) / 10);
    else if (k === '?') { keysOpen = !keysOpen; menuOpen = false; }
    else if (k === 'Escape' && (keysOpen || menuOpen)) { keysOpen = false; menuOpen = false; }
    else done = false;
    if (!done) return;
    e.preventDefault(); e.stopImmediatePropagation();
    lastMove = Date.now(); draw();
  }, true);

  // Used by content.js: hide the bar for the whole capture.
  window.__ppVid = {
    hold(on) { hold = !!on; if (hold) hide(); },
    // For the automatic checks.
    state: () => ({ shown: el.style.display === 'block' && !!cur, set: { ...set }, mem, posted: $('.pv').textContent, why: $('.pd').title, height: Math.round($('.bar').getBoundingClientRect().height) }),
  };
})();
