// Reverse image search helper. Runs on Google, Yandex and Bing pages, but only does
// anything in a tab that PageProof's reverse search page opened (it asks first).
// It hands the picture to the site's own upload box, then reads the links from the results.
(() => {
  if (window.__ppRs || window.top !== window) return;
  window.__ppRs = true;
  const api = globalThis.browser || globalThis.chrome;
  const host = location.hostname;
  const engine = /(^|\.)google\.[a-z.]+$/.test(host) ? 'google' : /(^|\.)yandex\.[a-z.]+$/.test(host) ? 'yandex' : /(^|\.)bing\.com$/.test(host) ? 'bing' : null;
  if (!engine) return;
  const send = msg => { try { return api.runtime.sendMessage(msg); } catch (e) { return Promise.resolve(null); } };
  // 4.50 (pick): this tab sits in the background, where the browser stretches every short
  // wait to at least a second (ten waits of 0.15 s took 10 s in a test). So the waits come from
  // PageProof's background clock, which is not slowed down. A tab on screen, or no answer from the
  // background, uses the page's own timer as before.
  const pageSleep = ms => new Promise(r => setTimeout(r, ms));
  const sleep = ms => {
    if (document.visibilityState === 'visible') return pageSleep(ms);
    const t0 = Date.now();
    return Promise.resolve(send({ type: 'rsSleep', ms })).catch(() => null)
      .then(ok => { const left = ms - (Date.now() - t0); return ok || left <= 5 ? null : pageSleep(left); });
  };
  // 4.50 (pick): pictures that wait until they are scrolled into view never load in a
  // background tab (0 of 80 in a test, even when scrolled), so they are told to load straight away.
  // Pictures a page keeps in a data-... attribute until they are seen are read from there (imgSrc).
  const eager = () => { try { for (const i of document.querySelectorAll('img[loading="lazy"], iframe[loading="lazy"]')) i.loading = 'eager'; } catch (e) { /* fine */ } };

  // Sites that belong to the search engines themselves never count as a match.
  const OWN = /(^|\.)(google\.[a-z.]+|gstatic\.com|googleusercontent\.com|googleapis\.com|googlesyndication\.com|doubleclick\.net|yandex\.[a-z.]+|ya\.ru|yastatic\.net|yandex\.net|bing\.com|bing\.net|bingapis\.com|microsoft\.com|msn\.com|live\.com|microsoftonline\.com)$/i;

  // ---------- spotting "are you a robot" checks ----------
  function robotCheck() {
    const p = location.pathname, t = (document.title + ' ' + (document.body ? document.body.innerText.slice(0, 1500) : '')).toLowerCase();
    // Google's real robot check is its /sorry/ page (with a captcha form or reCAPTCHA box). A normal
    // results page is never treated as one, whatever its words say (4.125).
    // 2026-12-11: a reCAPTCHA frame alone only counts when the page has no results list: Google
    // also loads invisible reCAPTCHA frames on normal pages, and a false robot check slowed Keep
    // searching for the whole day.
    if (engine === 'google') return p.startsWith('/sorry') || !!document.querySelector('#captcha-form, form[action*="/sorry/"]') || (!!document.querySelector('iframe[src*="recaptcha"]') && !document.querySelector('#rso, #search'));
    if (engine === 'yandex') return /showcaptcha|checkcaptcha/.test(p) || !!document.querySelector('.CheckboxCaptcha, .AdvancedCaptcha, form[action*="captcha"]');
    return !!document.querySelector('#b_captcha, iframe[src*="challenges.cloudflare"], iframe[src*="captcha"]') || /verify you are a human|one last step|solve the challenge/.test(t);
  }

  // 4.125: what the robot page looked like, for the rest log (address path and first words only).
  const robotSeen = () => ({ path: location.pathname, top: document.body ? clean(document.body.innerText).slice(0, 140) : '', sorry: location.pathname.startsWith('/sorry'),
    form: !!document.querySelector('#captcha-form, form[action*="/sorry/"]'), box: !!document.querySelector('iframe[src*="recaptcha"], iframe[src*="captcha"], iframe[src*="challenges.cloudflare"]') });

  // 4.106 (Ben, 2026-12-02): when Google limits an internet connection it often does not ask
  // "are you a robot". It sends its normal results page with the results list left empty (or a
  // page with only a "Continue" button). Lens's "Visual matches" lists look-alike pictures for
  // every photo, even one nobody has posted yet, so a page with no results at all means Google is
  // holding back, not that nothing was found. Checked on Ben's connection: a famous landmark
  // photo came back as a blank page while plain searches got the robot page.
  function googleBlank() {
    if (engine !== 'google') return false;
    if (googleLostPic() || googleNoMatch()) return false;
    const outside = [...document.querySelectorAll('a[href]')].some(a => !!external(a.href));
    if (outside) return false;
    const list = document.querySelector('#rso, #search');
    if (list && !clean(list.innerText)) return true;                       // results list left empty
    if (!document.querySelector('#rso')) {                                  // a page with just a Continue button
      for (const b of document.querySelectorAll('button, a, input[type=submit], [role="button"]')) {
        if (/^continue$/i.test(clean(b.innerText || b.value || ''))) return true;
      }
    }
    return false;
  }
  // 2026-12-17 (Ben's stats file): Google's "Image not found. The image you're searching with ..."
  // page. Google lost the uploaded picture between its tabs. Its list is empty, so it was read as
  // a blank page: Google rested 20 minutes and the speed ladder stepped down, although Google was
  // not limiting anything. It is a one-off hiccup with this photo: searched there again later.
  function googleLostPic() {
    if (engine !== 'google' || !document.body) return false;
    const t = clean(document.body.innerText).slice(0, 2000);
    return /\bImage not found\b/i.test(t) && /image you.{0,2}re searching with/i.test(t);
  }

  // 2026-12-22 (Ben: "Google paused saying it came up blank, so I searched an image myself and it
  // worked"): Google's own "No matches for your search. To get better results, try ..." page. Its
  // list is empty too, so it was read as a blank page and Google rested, although other photos got
  // results in between. It is Google's answer about this one photo; revsearch.js noMatchPage()
  // decides what it means (only several different photos in a row can be Google holding back).
  function googleNoMatch() {
    if (engine !== 'google' || !document.body) return false;
    if ([...document.querySelectorAll('a[href]')].some(a => !!external(a.href))) return false;
    return /\bNo matches for your search\b/i.test(clean(document.body.innerText).slice(0, 3000));
  }

  // 4.110 (Ben, 2026-12-02): Google now hides each result behind a coded link
  // (google.com/goto?url=<code>), and the website is not in the page any more. The background asks
  // Google where each coded link of the results goes (without opening the website) and the
  // link is given its real address, so the usual reading below works as before.
  async function unGoto() {
    if (engine !== 'google') return 0;
    const isCoded = a => { try { const u = new URL(a.href); return /google\./.test(u.hostname) && (u.pathname === '/goto' || u.pathname === '/url') && !external(a.href); } catch (e) { return false; } };
    const area = document.querySelector('#rso') || document.querySelector('#search') || document;
    const as = [...area.querySelectorAll('a[href]')].filter(isCoded);
    if (!as.length) return 0;
    const urls = [...new Set(as.map(a => a.href))].slice(0, 90);
    send({ type: 'rsStage', stage: 'results', more: true });          // this takes a few seconds: not a stuck tab
    const map = (await send({ type: 'rsGoto', urls }).catch(() => null)) || {};
    let n = 0;
    for (const a of as) { const real = map[a.href]; if (real) { a.setAttribute('data-pp-coded', a.href); a.setAttribute('href', real); n++; } }
    return n;
  }

  // 4.110: Google keeps each result's details in the page's own code: the page it is on, its
  // title and the full-size picture with its size ({"2003":[null,id,pageUrl,title]} next to
  // [0,id,[thumb,h,w],[picture,h,w]]). Each result box carries the same id (id="e-<id>").
  // Read from there first: no extra requests to Google at all.
  const unq = v => { try { return JSON.parse('"' + v + '"'); } catch (e) { return ''; } };
  function googleData(exact) {
    if (engine !== 'google') return [];
    let code = '';
    for (const sc of document.scripts) { const t = sc.textContent || ''; if (t.includes('"2003":[null,')) code += t + '\n'; }
    if (!code) return [];
    const S = '"((?:[^"\\\\]|\\\\.)*)"';
    const R = new RegExp('\\[0,"([\\w-]+)",\\[' + S + ',(\\d+),(\\d+)\\],\\[' + S + ',(\\d+),(\\d+)\\][\\s\\S]{0,800}?"2003":\\[null,"[^"]*",' + S + ',' + S, 'g');
    const byId = new Map();
    for (const m of code.matchAll(R)) {
      const url = external(unq(m[8]));
      if (!url || byId.has(m[1])) continue;
      const img = unq(m[5]), h = +m[6], w = +m[7];
      byId.set(m[1], { url, title: clean(unq(m[9])), thumb: unq(m[2]), img: /^https?:/i.test(img) && !OWN.test(RS_HOST(img)) ? img : '', ...(w >= 50 && h >= 50 ? { w, h } : {}), exact });
    }
    // In the order the results are shown; any left over after them.
    const out = [], seen = new Set();
    for (const el of document.querySelectorAll('[id^="e-"]')) { const id = el.id.slice(2); if (byId.has(id) && !seen.has(id)) { seen.add(id); out.push(byId.get(id)); } }
    for (const [id, l] of byId) if (!seen.has(id)) out.push(l);
    return out;
  }
  // Google's results: from the page's own details first; otherwise the links themselves (coded
  // links are first asked where they go).
  async function googleLinks(exact) {
    const fromData = googleData(exact);
    if (!fromData.length) await unGoto();
    const byUrl = new Map();
    for (const l of fromData) if (!byUrl.has(l.url)) byUrl.set(l.url, l);      // the first (Google's best) of a page's pictures
    for (const l of genericLinks(exact)) { const had = byUrl.get(l.url); if (!had) byUrl.set(l.url, l); else { if (!had.thumb && l.thumb) had.thumb = l.thumb; if (!had.title && l.title) had.title = l.title; } }
    return [...byUrl.values()];
  }

  // 4.106.3: what a Google page looked like when PageProof read no links off it, so the cause can be
  // told apart (blank page, a "Continue" page, or a changed layout). Counts and Google's own page
  // text only: never the photo, a site or a client.
  function googleDiag() {
    const all = [...document.querySelectorAll('a[href]')];
    const rso = document.querySelector('#rso'), srch = document.querySelector('#search');
    let outside = 0, viaUrl = 0, coded = 0;
    for (const a of all) { if (external(a.href)) outside++; if (/\/url\?/.test(a.getAttribute('href') || '')) viaUrl++; if (/\/goto\?/.test(a.getAttribute('href') || '')) coded++; }
    const top = document.body ? clean(document.body.innerText).slice(0, 260) : '';
    let params = [];
    try { params = [...new URL(location.href).searchParams.keys()]; } catch (e) { /* none */ }
    return { at: Date.now(), path: location.pathname, udm: new URLSearchParams(location.search).get('udm') || '', params: params.join(','),
      rso: rso ? clean(rso.innerText).length : -1, search: srch ? clean(srch.innerText).length : -1,
      links: all.length, outside, viaUrl, coded, solved: document.querySelectorAll('a[data-pp-coded]').length, data: googleData(false).length, inRso: rso ? rso.querySelectorAll('a[href]').length : 0,
      pics: rso ? rso.querySelectorAll('img').length : document.querySelectorAll('img').length,
      clicky: document.querySelectorAll('[data-action-url], [data-lpage], [data-url]').length,
      frames: document.querySelectorAll('iframe').length, cont: /(^| )continue( |$)/i.test(top), top };
  }
  // 4.106.3: go to Google's Exact or Visual matches through Google's own tab link (it carries
  // whatever Google needs), and only build the address by hand when there is no such link.
  function googleTab(udm) {
    for (const a of document.querySelectorAll('a[href*="udm=' + udm + '"]')) {
      try { const u = new URL(a.href); if (/google\./.test(u.hostname) && u.pathname === '/search' && u.searchParams.get('udm') === udm) return u.href; } catch (e) { /* not an address */ }
    }
    const u = new URL(location.href); u.searchParams.set('udm', udm); return u.href;
  }
  // 2026-12-10: Google renumbered its Lens tabs. "Visual matches" is udm=44 now, and udm=26 became
  // the "All" page, which has no result details in it (only coded links, so almost nothing could
  // be read). The Visual matches tab is found by its name first, then by its number, so the next
  // renumbering doesn't break it again.
  const VIS_UDMS = ['44', '26'];
  let WORDS = '';                                      // set in main()
  function visualLink() {
    for (const a of document.querySelectorAll('a[href*="udm="]')) {
      try {
        const u = new URL(a.href);
        if (!/google\./.test(u.hostname) || u.pathname !== '/search' || u.searchParams.has('tbs')) continue;
        if (/^visual matches$/i.test((a.textContent || '').trim()) && u.searchParams.get('udm') !== '48') return u.href;
      } catch (e) { /* not an address */ }
    }
    for (const n of VIS_UDMS) for (const a of document.querySelectorAll('a[href*="udm=' + n + '"]')) {
      try { const u = new URL(a.href); if (/google\./.test(u.hostname) && u.pathname === '/search' && u.searchParams.get('udm') === n && !u.searchParams.has('tbs')) return u.href; } catch (e) { /* not an address */ }
    }
    return '';
  }
  function goVisual() {
    const href = visualLink();
    let udm = VIS_UDMS[0];
    try { if (href) udm = new URL(href).searchParams.get('udm') || udm; } catch (e) { /* keep 44 */ }
    sessionStorage.setItem('ppGoogleVis', udm);
    let to = href || googleTab(udm);
    // A second try with words (search pick 4): Google's Visual matches take words with the picture.
    if (WORDS) try { const u = new URL(to); u.searchParams.set('q', WORDS); to = u.href; } catch (e) { /* without the words */ }
    location.replace(to);
  }
  const onVisual = () => { const udm = new URLSearchParams(location.search).get('udm'); return !!udm && udm === (sessionStorage.getItem('ppGoogleVis') || VIS_UDMS[0]); };

  // 4.111 (Ben's picks 1, 4, 5, 2026-12-02): a results page that is clearly full of results
  // (many pictures and links) but gave PageProof no links means the site changed its page.
  // That is said straight away (not "found nothing"), and a copy of the page goes to
  // Documents › PageProof › problems so Claude can see what changed.
  function resultsLookFull() {
    const area = engine === 'google' ? (document.querySelector('#rso') || document.querySelector('#search'))
      : engine === 'yandex' ? (document.querySelector('.CbirSites') || document.querySelector('main')) : document.querySelector('main, #b_content');
    const box = area || document.body;
    if (!box) return false;
    const pics = [...box.querySelectorAll('img')].filter(bigEnough).length;
    return pics >= 8 && box.querySelectorAll('a[href]').length >= 10;
  }
  // Where a search tab is, without anything that could name the photo: site, path and Google's tab.
  function whereNow() {
    try { const u = new URL(location.href), udm = u.searchParams.get('udm'); return u.hostname + u.pathname + (udm ? ' udm=' + udm : ''); } catch (e) { return 'an unknown page'; }
  }
  function pageCopy() {
    try { return ('<!-- PageProof copy of ' + location.href + ' at ' + new Date().toISOString() + ' -->\n' + document.documentElement.outerHTML).slice(0, 6e6); } catch (e) { return ''; }
  }

  // ---------- handing the picture over ----------
  async function pictureFile(pic) {
    const blob = await (await fetch(pic.dataUrl)).blob();
    return new File([blob], pic.name || 'picture.jpg', { type: blob.type || 'image/jpeg' });
  }
  function setFile(input, file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  async function findInput(selectors, buttons, ms) {
    const until = Date.now() + ms;
    let clicked = false;
    while (Date.now() < until) {
      for (const s of selectors) { const el = document.querySelector(s); if (el) return el; }
      if (!clicked && Date.now() > until - ms / 2) {
        for (const s of buttons) { const b = document.querySelector(s); if (b) { b.click(); clicked = true; break; } }
      }
      await sleep(300);
    }
    return null;
  }

  async function upload(pic) {
    const file = await pictureFile(pic);
    try { ['ppGoogleExact', 'ppGoogleVis', 'ppGoogleVisHop'].forEach(k => sessionStorage.removeItem(k)); } catch (e) { /* fine */ }
    await send({ type: 'rsStage', stage: 'results' });
    if (engine === 'google') {
      // Google Lens's own upload form. Same thing that happens when you drop a picture on Lens.
      const form = document.createElement('form');
      form.method = 'POST';
      form.enctype = 'multipart/form-data';
      form.action = 'https://lens.google.com/v3/upload?hl=en&re=df&st=' + Date.now() + '&ep=gisbubb';
      const input = document.createElement('input');
      input.type = 'file'; input.name = 'encoded_image'; input.hidden = true;
      form.append(input);
      document.documentElement.append(form);
      const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files;
      form.submit();
      return;
    }
    if (engine === 'yandex') {
      const input = await findInput(['input.CbirCore-FileInput', 'input[type=file][accept*="image"]', 'input[type=file]'],
        ['[class*="CbirButton"]', 'button[aria-label*="image" i]', '[class*="cbir" i] button'], 10000);
      if (!input) throw new Error('Yandex upload box not found');
      setFile(input, file);
      return;
    }
    const input = await findInput(['#sb_fileinput', 'input[type=file][accept*="image"]', 'input[type=file]'],
      ['#sbi_b', '[aria-label*="Search using an image" i]', '[aria-label*="visual search" i]'], 10000);
    if (!input) throw new Error('Bing upload box not found');
    sessionStorage.removeItem('ppBingHop');
    setFile(input, file);
  }

  // ---------- reading the links ----------
  const realUrl = href => {
    try {
      const u = new URL(href, location.href);
      if (/google\./.test(u.hostname) && u.pathname === '/url') return u.searchParams.get('q') || u.searchParams.get('url') || '';
      if (/bing\.com$/.test(u.hostname) && u.pathname.startsWith('/ck/')) {
        const v = u.searchParams.get('u') || '';
        if (v.startsWith('a1')) return atob(v.slice(2).replace(/-/g, '+').replace(/_/g, '/'));
        return '';
      }
      return u.href;
    } catch (e) { return ''; }
  };
  const external = href => {
    const r = realUrl(href);
    if (!/^https?:/i.test(r)) return '';
    try { return OWN.test(new URL(r).hostname) ? '' : r; } catch (e) { return ''; }
  };
  const sizeIn = text => {
    // "1,024x682" or "1024 × 682". Ignore numbers glued to other digits (post ids and so on).
    const n = '(\\d{1,2},\\d{3}|\\d{2,5})';
    for (const m of String(text || '').matchAll(new RegExp('(?<![\\d,.])' + n + '\\s*[×xX]\\s*' + n + '(?![\\d,])', 'g'))) {
      const w = +m[1].replace(',', ''), h = +m[2].replace(',', '');
      if (w >= 50 && h >= 50 && w <= 20000 && h <= 20000) return { w, h };
    }
    return {};
  };
  // 4.37.2: Google (and Yandex) put a tiny blank placeholder in a result's picture until it is
  // scrolled into view, and keep the real one in a data-... attribute. A placeholder is not a
  // picture: the real one is used instead, or nothing (so it is never mistaken for the thumb).
  const PLACEHOLDER = s => /^data:/i.test(s) && s.length < 400;
  const imgSrc = img => {
    if (!img) return '';
    const tries = [img.currentSrc, img.src, img.getAttribute('data-src'), img.getAttribute('data-iurl'), img.getAttribute('data-lazy-src'), img.getAttribute('data-original')];
    // 4.50: any other data-... attribute holding a picture address (lazy pictures in a background tab).
    for (const a of img.attributes) if (/^data-/i.test(a.name) && /^(https?:\/\/|data:image\/)/i.test(a.value)) tries.push(a.value);
    for (const s of tries) {
      if (!s || PLACEHOLDER(s) || !/^(https?:|data:image)/.test(s) || s.length >= 200000) continue;
      try { return new URL(s, location.href).href; } catch (e) { /* not an address */ }
    }
    return '';
  };
  // Big enough to be a result's picture (not an icon), even before it has loaded.
  const bigEnough = i => Math.max(i.naturalWidth || 0, i.width || 0, +i.getAttribute('width') || 0, i.getBoundingClientRect().width || 0) > 40;
  const RS_HOST = u => { try { return new URL(u).hostname.replace(/^(www|m|mobile)\./, ''); } catch (e) { return ''; } };
  const clean = s => (s || '').replace(/\s+/g, ' ').trim().slice(0, 300);

  function yandexLinks() {
    const out = [];
    for (const it of document.querySelectorAll('.CbirSites-Item')) {
      const a = it.querySelector('.CbirSites-ItemTitle a') || it.querySelector('a.CbirSites-ItemDomain');
      const url = a && external(a.href);
      if (!url) continue;
      const thumbA = it.querySelector('.CbirSites-ItemThumb a');
      const mark = it.querySelector('.Thumb-Mark');
      out.push({ url, title: clean(a.textContent), thumb: imgSrc(it.querySelector('img')), img: thumbA ? realUrl(thumbA.href) : '',
        ...sizeIn(mark && mark.textContent), exact: true });
    }
    return out;
  }
  // Bing. Two lists are read off its results page:
  //  1. "Pages with this image" (.vs-erci): pages Bing itself says show the same picture.
  //  2. 4.37.1: "Visual matches" (.iacfmit), top 60, the same way Google's are read. Each one
  //     carries the picture's own address (mediaurl), so PageProof's checker can compare it and
  //     throw out the look-alikes as "Different photo". (4.36.1 left these out; before that they
  //     were read without their pictures, which showed as "Picture blocked".)
  // Nothing else on the page is read.
  function bingLinks() {
    const out = [];
    for (const it of bingDocs().flatMap(d => [...d.querySelectorAll('.vs-erci')])) {
      const a = it.querySelector('a.vs-erlink, a[href]');
      const url = a && external(a.href);
      if (!url) continue;
      const t = it.querySelector('.vs-et');
      out.push({ url, title: clean(t ? t.textContent : a.textContent), thumb: imgSrc(it.querySelector('.vs-eri img')) || imgSrc(it.querySelector('img:not([src*="favicon"])')),
        ...sizeIn((it.querySelector('.vs-eod') || it).textContent), exact: true });
    }
    // Bing changed the list's look: still only the links inside that one section.
    const sec = bingDocs().map(d => d.querySelector('.vs-ema')).find(Boolean);
    if (!out.length && sec) {
      for (const a of sec.querySelectorAll('a[href]')) {
        const url = external(a.href);
        if (url) out.push({ url, title: clean(a.textContent), thumb: imgSrc(a.querySelector('img:not([src*="favicon"])')), exact: true });
      }
    }
    if (location.pathname === '/search') out.push(...bingVisual().slice(0, 60));
    return out;
  }
  function bingVisual() {
    const out = [];
    for (const it of document.querySelectorAll('.iacfmit')) {
      const a = it.querySelector('a[m]');
      let m = {};
      try { m = JSON.parse(a ? a.getAttribute('m') : '{}') || {}; } catch (e) { /* no details */ }
      let url = m.purl ? external(m.purl) : '';
      // 2026-12-10: the site's own link first (a selector list picked the title link, which goes to Bing).
      if (!url) { const d = it.querySelector('a.iacf_dm') || it.querySelector('.iacf_info a[href]'); url = d ? external(d.href) : ''; }
      if (!url) continue;
      let img = m.murl || '';
      if (!img) for (const h of [m.url, a && a.getAttribute('href')]) {
        try { const v = h && new URL(h, location.href).searchParams.get('mediaurl'); if (v) { img = v; break; } } catch (e) { /* not an address */ }
      }
      if (!/^https?:/i.test(img)) img = '';
      // A picture found by words (Bing's word search, below) carries neither: it is not a match.
      if (!m.purl && !img) continue;
      const q = h => { try { return new URL(String(h || ''), location.href).searchParams; } catch (e) { return new URLSearchParams(); } };
      const sp = q(m.url || (a && a.getAttribute('href'))), w = +sp.get('expw'), h = +sp.get('exph');
      out.push({ url, title: clean(m.t || (a && a.getAttribute('aria-label')) || ''), thumb: imgSrc(it.querySelector('img')), img,
        ...(w > 0 && h > 0 ? { w, h } : {}), exact: false });
    }
    return out;
  }
  // 2026-12-10 (a teammate's PC, Dec 7-9): Bing turned the picture search into a WORD search of a
  // caption it guessed from the photo: ordinary web results (li.b_algo) and
  // pictures found by those words, no "Pages with this image" list. Those are not matches.
  const bingWords = () => location.pathname === '/search' && !document.querySelector('.vs-ema, .vs-erci') && !!document.querySelector('li.b_algo')
    && ![...document.querySelectorAll('.iacfmit a[m]')].some(a => /"(purl|murl)"/.test(a.getAttribute('m') || '') || /mediaurl=/i.test(a.getAttribute('href') || ''));
  // Bing's own results page is showing (its "Pages with this image" tab is there), so no links
  // means Bing found no pages with this picture, not that Bing is broken.
  // 2026-12-15 (Ben's problem pages): Bing sometimes refuses the picture itself ("Unable to process
  // this search. Please try a different image or keywords.") and shows a word search under it.
  // That is Bing turning down one photo, not Bing changing its page.
  const bingRefused = () => [...document.querySelectorAll('#bcid-err-msg, #error-title, .errmsg, .error-title')].some(e => /unable to process this search/i.test(e.textContent || '') && e.getClientRects().length);
  // A search site's own "server error" page (Google: "502. That's an error."): a short hiccup.
  const serverError = () => { const t = ((document.body && document.body.innerText) || '').slice(0, 400); return /\b50[0-4]\.?\s+That[’']s an error\b/i.test(t) || /^\s*(?:50[0-4]\b|Service Unavailable|Bad Gateway|Gateway Time-?out)/i.test(t); };
  const bingPageOk = () => location.pathname === '/search' && !!(document.querySelector('.vs-ema') || document.querySelector('a[href*="vsa=3"]'));
  // Works on any layout: every link that leaves the search site, with the text and picture
  // nearest to it. Used for Google, and as a backup when the other sites change their pages.
  function genericLinks(exact) {
    const byUrl = new Map();
    // Each link's real address is worked out once. (It was worked out again for every link
    // around every link, which took seconds on Google's long "Visual matches" pages.)
    const memo = new Map();
    const extOf = a => { let v = memo.get(a); if (v === undefined) { v = external(a.href); memo.set(a, v); } return v; };
    for (const a of document.querySelectorAll('a[href]')) {
      const url = extOf(a);
      if (!url || a.closest('header, footer, nav, [role="navigation"]')) continue;
      // The block around this link: grow until it would also hold a different result.
      let box = a;
      while (box.parentElement && box.parentElement !== document.body) {
        const p = box.parentElement;
        const others = [...p.querySelectorAll('a[href]')].some(o => { const u = extOf(o); return u && u !== url; });
        if (others) break;
        box = p;
      }
      const cur = byUrl.get(url) || { url, title: '', thumb: '', exact };
      const heading = box.querySelector('h3, h2, [role="heading"]');
      const text = clean(heading ? heading.textContent : (a.getAttribute('aria-label') || a.textContent));
      if (text.length > cur.title.length && !/^https?:/.test(text)) cur.title = text;
      // 4.30: a picture inside a link to somewhere else belongs to that other result (or to
      // Google's own preview of your upload), never to this link.
      const mine = i => {
        if (/favicon/i.test(i.src) || !bigEnough(i) || !imgSrc(i)) return false;
        const own = i.closest('a[href]');
        return !own || own === a || extOf(own) === url;
      };
      if (!cur.thumb) cur.thumb = imgSrc([...box.querySelectorAll('img')].find(mine));
      // 4.37.2: some results (Facebook posts, X posts, YouTube videos) carry a second link, to
      // the group, account or channel, so the block above stops at the link itself and its
      // picture sits just outside. Look a few steps further out, but only where this result is
      // the only one around and there is exactly one picture that can be its own.
      if (!cur.thumb) {
        let up = box;
        for (let k = 0; k < 4 && up.parentElement && up.parentElement !== document.body; k++) {
          up = up.parentElement;
          const urls = new Set([...up.querySelectorAll('a[href]')].map(extOf).filter(Boolean));
          if ([...urls].some(u => RS_HOST(u) !== RS_HOST(url))) break;     // another result is in here
          // The result's own title link decides whose picture it is (not the group or account link).
          const h = up.querySelector('a[href] h3, a[href] h2, a[href] [role="heading"]'), titleA = h && h.closest('a[href]');
          if (titleA && extOf(titleA) !== url) break;
          const pics = [...up.querySelectorAll('img')].filter(mine);
          if (pics.length === 1) { cur.thumb = imgSrc(pics[0]); break; }
          if (pics.length > 1) break;
        }
      }
      if (!cur.w) Object.assign(cur, sizeIn(box.textContent));
      byUrl.set(url, cur);
    }
    return [...byUrl.values()];
  }

  // Google's Visual matches: only the top 60 are kept, so the scroll walk stops once about that many
  // results are on the page (2026-12-07), instead of walking down the whole long list.
  const VISUAL_MAX = 60;
  // True once the 60th different outside page in the results has been scrolled past (with 10 more
  // below it). Coded links not yet worked out don't count, so a page like that is walked in full as before.
  function visualEnough() {
    if (engine !== 'google' || !onVisual()) return false;
    const area = document.querySelector('#rso') || document.querySelector('#search');
    if (!area) return false;
    const seen = new Set(); let nth = null;
    for (const a of area.querySelectorAll('a[href]')) {
      const u = external(a.href);
      if (!u || seen.has(u)) continue;
      seen.add(u); if (seen.size === VISUAL_MAX) nth = a;
      if (seen.size >= VISUAL_MAX + 10) return nth.getBoundingClientRect().top < innerHeight;
    }
    return false;
  }
  async function settle() {
    // Let the results appear, and scroll down a little so more of them load.
    let last = -1, same = 0;
    eager();
    for (let i = 0; i < 24; i++) {
      eager();
      const n = document.querySelectorAll('a[href]').length;
      if (n === last && n > 30) { if (++same >= 3) break; } else same = 0;
      last = n;
      if (i === 6 || i === 10) window.scrollTo(0, document.body.scrollHeight);
      await sleep(500);
    }
    // 4.37.2: walk down the whole list one screen at a time. Pictures only load when they come
    // into view; jumping straight to the bottom skipped the middle, and those results were read
    // with no picture ("Picture blocked").
    const stepH = Math.max(300, Math.round(innerHeight * 0.8));
    for (let y = 0, n = 0; y < document.body.scrollHeight && n < 60; y += stepH, n++) {
      window.scrollTo(0, y); if (n % 4 === 3) eager(); await sleep(150);
      if (n % 4 === 3 && visualEnough()) break;
    }
    eager();
    await sleep(400);
    window.scrollTo(0, 0);
  }

  async function readResults() {
    const r0 = Date.now();
    await settle();
    const readMs = Date.now() - r0;   // 2026-12-07: how long waiting and scrolling took (step times)
    if (robotCheck()) return send({ type: 'rsCaptcha', seen: robotSeen() });
    // Bing's word search: its Visual Matches tab is tried once for this picture before giving up.
    if (engine === 'bing' && bingWords()) {
      const u = new URL(location.href), bc = u.searchParams.get('bcid') || '1';
      if (u.searchParams.get('vsa') !== '2' && sessionStorage.getItem('ppBingVsa2') !== bc) { sessionStorage.setItem('ppBingVsa2', bc); u.searchParams.set('vsa', '2'); location.replace(u.href); return; }
      const got = bingLinks();
      if (!got.length && bingRefused()) return send({ type: 'rsResults', links: [], pageUrl: location.href, refused: true, tm: { read: readMs } });
      if (!got.length) return send({ type: 'rsResults', links: [], pageUrl: location.href, wordSearch: true, tm: { read: readMs } });
    }
    let links = engine === 'yandex' ? yandexLinks() : engine === 'bing' ? bingLinks() : [];
    if (engine === 'google') {
      const u = new URL(location.href);
      if (u.searchParams.get('udm') === '48') {
        sessionStorage.setItem('ppGoogleExact', JSON.stringify(await googleLinks(true)));
        sessionStorage.setItem('ppGoogleRead1', String(Date.now() - r0));
        send({ type: 'rsStage', stage: 'results', more: true });
        goVisual(); return;
      }
      let exact = [];
      try { exact = JSON.parse(sessionStorage.getItem('ppGoogleExact') || '[]'); } catch (e) { /* none */ }
      sessionStorage.removeItem('ppGoogleExact');
      // Visual matches can be long and mostly look-alikes: keep the top 60. The line-up check hides the different photos.
      // 2026-12-07 (Ben: "visual gets worse the further you scroll, check"): each keeps its place in
      // the Visual list (vr), so the stats show where real copies turn up.
      links = exact.concat((await googleLinks(false)).slice(0, VISUAL_MAX).map((l, i) => ({ ...l, vr: i + 1 })));
    }
    // Never on Bing: the rest of its page is look-alike photos and related pages, not matches.
    if (!links.length && engine === 'google') links = await googleLinks(true);
    else if (!links.length && engine !== 'bing') links = genericLinks(true);
    let diag = engine === 'google' && !links.length ? googleDiag() : null;
    if (diag && googleLostPic()) return send({ type: 'rsFail', hiccup: true, why: 'Google lost the picture before it showed any matches (its "Image not found" page), so this photo is searched there again later' });
    // 4.125 (Ben, 2026-12-03): a page that looks blank is given one more chance before Google is
    // rested: Google sometimes fills its list a few seconds late. Wait, look again, and read it if
    // results came in. Only a page that is still blank counts as Google limiting.
    // Google's "No matches for your search" page gets the same second look.
    if (diag && (googleBlank() || googleNoMatch())) {
      await sleep(5000); eager(); window.scrollTo(0, document.body.scrollHeight); await sleep(1500); window.scrollTo(0, 0);
      if (robotCheck()) return send({ type: 'rsCaptcha', seen: robotSeen() });
      links = await googleLinks(false);
      if (!links.length && googleNoMatch()) return send({ type: 'rsNoMatch', diag: { ...googleDiag(), again: true }, pageUrl: location.href, tm: { read: readMs } });
      if (!links.length) { diag = googleDiag(); if (googleBlank()) return send({ type: 'rsLimited', diag: { ...diag, again: true }, page: pageCopy() }); }
      else diag = null;
    }
    // Drop duplicates and tiny junk.
    const seen = new Set();
    links = links.filter(l => l.url && !seen.has(l.url) && seen.add(l.url)).slice(0, 150);
    if (!links.length && engine === 'bing' && bingRefused()) return send({ type: 'rsResults', links: [], pageUrl: location.href, refused: true, tm: { read: readMs } });
    if (!links.length && resultsLookFull()) return send({ type: 'rsResults', links, pageUrl: location.href, unreadable: true, diag: diag || googleDiag(), page: pageCopy() });
    const read1 = +(sessionStorage.getItem('ppGoogleRead1') || 0); sessionStorage.removeItem('ppGoogleRead1');
    await send({ type: 'rsResults', links, pageUrl: location.href, pageOk: engine === 'bing' && bingPageOk(), diag, tm: { read: readMs + read1, read1 } });
  }

  // ---------- which step are we on? ----------
  async function onResultsPage() {
    const u = new URL(location.href);
    if (engine === 'google') {
      // 2026-12-10: Google dropped the search and showed its home page (a coworker's Chrome, stuck on
      // /webhp?udm=48): nothing will come, so say so now instead of waiting 40 seconds.
      if (!u.hostname.startsWith('lens.') && u.pathname === '/webhp' && sessionStorage.getItem('ppGoogleExact') === null) throw new Error('Google dropped the picture search and showed its home page (stuck on ' + whereNow() + ')');
      if (u.hostname.startsWith('lens.') || u.pathname !== '/search') return lensEscape() ? 'moved' : 'wait';
      // Two pages: first Google's "Exact matches" (udm=48), then its "Visual matches" (udm=26),
      // which lists many more pages. PageProof's own line-up check sorts out which are really the same photo.
      // 2026-12-10: Google's tab numbers change (Visual matches was 26, is 44 now), see goVisual.
      const udm = u.searchParams.get('udm');
      const haveExact = sessionStorage.getItem('ppGoogleExact') !== null;
      if (udm === '48' && !haveExact) return 'read';
      if (haveExact && onVisual()) return 'read';
      if (haveExact) {
        // Not on Visual matches yet: go there, at most twice (then read whatever this page shows).
        const hops = +(sessionStorage.getItem('ppGoogleVisHop') || 0);
        if (hops >= 2) return 'read';
        sessionStorage.setItem('ppGoogleVisHop', String(hops + 1));
        goVisual(); return 'moved';
      }
      location.replace(googleTab('48')); return 'moved';
    }
    if (engine === 'yandex') {
      if (!u.searchParams.get('cbir_id')) return 'wait';
      if (u.searchParams.get('cbir_page') !== 'sites') { u.searchParams.set('cbir_page', 'sites'); location.replace(u.href); return 'moved'; }
      return 'read';
    }
    if (u.pathname === '/search' && u.searchParams.get('bcid')) {
      const v2 = u.searchParams.get('vsa') === '2' && sessionStorage.getItem('ppBingVsa2') === u.searchParams.get('bcid');   // word search: Visual Matches tab
      if (u.searchParams.get('vsa') !== '3' && !v2) { u.searchParams.set('vsa', '3'); location.replace(u.href); return 'moved'; }
      return 'read';
    }
    // 4.37.1: a picture search on Bing first opens the picture in a pop-up box (view=detailV2)
    // over the Bing Images front page. The front page behind it is Bing's trending pictures
    // (sports news and so on), not results: that is what was being read before. The real list
    // is on Bing's results page (/search?...bcid...), reached from the box's "Visual search".
    if (u.pathname.startsWith('/images/search') && /detailv2/i.test(u.search)) return bingHop();
    return 'wait';
  }
  // 2026-12-10 (a coworker's new Chrome: "The results page never appeared" on every Google search):
  // when Google leaves the tab on a page that is not its results page (a Lens page of its own, or a
  // page in between), after 12 seconds PageProof looks in that page for the address of Google's
  // results page for this picture (it carries vsrid) and goes there itself, once per page.
  let lensSince = 0, lensTried = false;
  function lensEscape() {
    if (!lensSince) lensSince = Date.now();
    if (lensTried || Date.now() - lensSince < 12000) return false;
    lensTried = true;
    const ok = h => { try { const x = new URL(h, location.href); return /(^|\.)google\.[a-z.]+$/.test(x.hostname) && !x.hostname.startsWith('lens.') && x.pathname === '/search' && (x.searchParams.has('vsrid') || [...x.searchParams.keys()].some(k => k.startsWith('lns_'))) ? x : null; } catch (e) { return null; } };
    let to = null;
    for (const a of document.querySelectorAll('a[href*="vsrid"], a[href*="lns_"]')) { to = ok(a.getAttribute('href')); if (to) break; }
    if (!to) {
      const html = document.documentElement.innerHTML;
      for (const m of html.matchAll(/https?:(?:\\?\/){2}www\.google\.[a-z.]+(?:\\?\/)search\?[^"'\s<>]*vsrid[^"'\s<>]*/g)) {
        const raw = m[0].replace(/\\\//g, '/').replace(/\\u0026|\\x26|&amp;/g, '&').replace(/\\u003d|\\x3d/g, '=');
        to = ok(raw); if (to) break;
      }
    }
    if (!to) return false;
    send({ type: 'rsStage', stage: 'results', more: true });
    if (!to.searchParams.get('udm')) to.searchParams.set('udm', '48');
    location.replace(to.href);
    return true;
  }
  const bingBox = () => { try { const f = document.querySelector('#OverlayIFrame'); return f && f.contentDocument; } catch (e) { return null; } };
  const bingDocs = () => [document, bingBox()].filter(Boolean);
  let hopSince = 0;
  function bingHop() {
    if (!hopSince) hopSince = Date.now();
    // The box's own "Visual search" button: Bing's results page for this very picture.
    const box = bingBox();
    const btn = box && box.querySelector('.mivsb, [aria-label*="Visual search" i]');
    const tries = +(sessionStorage.getItem('ppBingHop') || 0);
    if (btn && tries < 2) {
      if (Date.now() - hopSince < 1500) return 'wait';           // let the box finish loading
      sessionStorage.setItem('ppBingHop', String(tries + 1));
      btn.click(); hopSince = Date.now() + 6000; return 'wait';
    }
    // No button: a link in the box to that results page.
    if (box) for (const a of box.querySelectorAll('a[href*="bcid="]')) {
      try {
        const t = new URL(a.getAttribute('href'), location.href);
        if (t.hostname.endsWith('bing.com') && t.pathname === '/search' && t.searchParams.get('bcid')) {
          t.searchParams.set('vsa', '3'); location.assign(t.href); return 'moved';
        }
      } catch (e) { /* not an address */ }
    }
    // Still here after 15 seconds: read whatever "Pages with this image" the box itself shows.
    return Date.now() - hopSince > 15000 ? 'read' : 'wait';
  }

  // PageProof's search tabs show the PageProof logo and name in the tab bar, so it is clear they
  // are PageProof's (and not tabs you opened). The site keeps trying to put its own icon back.
  const LOGO = 'data:image/png;base64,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';
  const ENGINE_NAME = { google: 'Google Lens', yandex: 'Yandex', bing: 'Bing' };
  let branded = false;
  function brand() {
    if (branded) return;
    branded = true;
    const want = '🔒 PageProof · ' + ENGINE_NAME[engine] + ' · leave open';
    const fix = () => {
      if (!document.head) return;
      // Every icon the site gives (some put theirs outside the head, or as a "shortcut icon"
      // or "apple-touch-icon"), not only the ones in the head.
      const links = document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="mask-icon"]');
      if (links.length !== 1 || links[0].href !== LOGO || links[0].parentNode !== document.head) {
        links.forEach(l => l.remove());
        const l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/png'; l.href = LOGO; document.head.appendChild(l);
      }
      if (document.title !== want) document.title = want;
    };
    fix();
    if (!document.head) return;
    const opts = { childList: true, subtree: true, characterData: true };
    const mo = new MutationObserver(() => { mo.disconnect(); fix(); mo.observe(document.head, opts); });
    mo.observe(document.head, opts);
    // Yandex and Bing change the page without reloading it and can put their icon back from
    // outside the head: a cheap look every 2 seconds catches that too.
    setInterval(fix, 2000);
  }

  // Right-click › Find copies of it (background.js openPictureSearch): this is your own tab, so the
  // picture is only handed to the site's upload box, and the results page is left for you to read.
  async function rightClickSearch() {
    // A robot check or a cookie question first: the picture waits until you are past it.
    if (robotCheck() || host.startsWith('consent.')) return;
    const job = await Promise.resolve(send({ type: 'rcHello', engine })).catch(() => null);
    if (!job || !job.pic) return;
    const from = location.href;
    // Google leaves this page by itself. Yandex and Bing sometimes stay on it: once more, then
    // the old way, by the picture's web address.
    for (const wait of engine === 'google' ? [40000] : [15000, 15000]) {
      try { await upload(job.pic); } catch (e) { break; }
      const until = Date.now() + wait;
      while (Date.now() < until) {
        await sleep(500);
        if (location.href !== from || robotCheck()) return;
      }
    }
    if (job.byUrl) location.replace(job.byUrl);
  }

  async function main() {
    // The logo goes on straight away when the background says this is one of PageProof's search
    // tabs (it used to wait for the results page's answer, which could come late or not at all).
    send({ type: 'rsIsMine' }).then(r => { if (r && r.mine) { if (document.head) brand(); else document.addEventListener('DOMContentLoaded', brand, { once: true }); } }).catch(() => {});
    const hi = await send({ type: 'rsHello', engine, url: location.href });
    if (!hi || !hi.task) return rightClickSearch();    // not one of PageProof's search tabs
    if (typeof hi.words === 'string') WORDS = hi.words.slice(0, 80);
    if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
    brand();
    await sleep(800);
    if (robotCheck()) { send({ type: 'rsCaptcha', seen: robotSeen() }); return; }
    try {
      if (hi.stage === 'upload') { await upload(hi.pic); }
      // Pages that change without reloading (Yandex, Bing): keep checking the address.
      const until = Date.now() + 40000, t0 = Date.now();
      let again = false;
      while (Date.now() < until) {
        if (robotCheck()) { send({ type: 'rsCaptcha', seen: robotSeen() }); return; }
        if (serverError()) { send({ type: 'rsFail', hiccup: true, why: ENGINE_NAME[engine] + ' had a short server hiccup (its own error page), so this photo is searched there again later' }); return; }
        // 2026-12-15 (Ben's problem pages): Yandex sometimes stays on its start page after the
        // picture was handed over. It gets the picture once more before giving up.
        if (engine === 'yandex' && hi.stage === 'upload' && !again && Date.now() - t0 > 15000 && !new URL(location.href).searchParams.get('cbir_id')) { again = true; await upload(hi.pic).catch(() => {}); }
        const step = await onResultsPage();
        if (step === 'moved') return;
        if (step === 'read') { await readResults(); return; }
        await sleep(700);
      }
      // 2026-12-10 (Ben: Google Lens never worked on a coworker's new Chrome, and nothing said why):
      // a failed search says where the tab got stuck (site, path, Google's tab) and hands over a
      // copy of that page, which goes to Documents › PageProof › problems for Claude.
      if (hi.stage !== 'upload') send({ type: 'rsFail', why: 'The results page never appeared (stuck on ' + whereNow() + ')', page: pageCopy() });
      else if (engine === 'google') send({ type: 'rsFail', why: 'The picture was sent but no results page came (stuck on ' + whereNow() + ')', page: pageCopy() });
    } catch (e) {
      send({ type: 'rsFail', why: String(e && e.message || e).slice(0, 200) + ' (on ' + whereNow() + ')', page: pageCopy() });
    }
  }
  main();
})();
