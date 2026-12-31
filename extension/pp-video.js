// Video search (Ben's picks 1 to 8, 2026-12-30): find websites using a video client's videos by
// searching their names and handles, the Google routine he did by hand.
//
//  - A video client has many names and many handles per network, all searched together.
//  - They are joined into about 4 searches (names, handles, credit words, embedded posts) on Bing and
//    Google. Google waits 45 to 90 seconds between searches; the pages are read meanwhile.
//  - Every page listed is opened (without cookies) and read: the code of an embedded post names the
//    account it belongs to, so that is certain. Then a player with a credit, a credit, only the name.
//  - Nothing is answered by itself. A search that could not finish says so and carries on later; it
//    never counts as "nothing found". PageProof never tries to get past a robot check.
// Used by ui/pp-video.js (the page) and runner.js (the weekly repeat).
const PP_VIDEO = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const DAY = 864e5;
  const NETS = [['ig', 'Instagram', 'instagram.com'], ['tt', 'TikTok', 'tiktok.com'], ['fb', 'Facebook', 'facebook.com'], ['yt', 'YouTube', 'youtube.com'], ['x', 'X', 'x.com']];
  const NET_NAME = Object.fromEntries(NETS.map(n => [n[0], n[1]]));
  const ENGINES = ['bing', 'google'];
  const KINDS = ['embed', 'same', 'own', 'credit', 'maybe', 'name', 'unread'];
  // Part 2: a page can also be found by a picture of the video (pp-clips.js). tk = what its text says,
  // pics = the stills that matched. The surest of the two is its place in Results.
  function mergeKind(tk, pics) {
    const vs = Object.values(pics || {}).map(p => p.v);
    if (!vs.length) return tk;
    return tk === 'embed' ? 'embed' : vs.includes('same') ? 'same' : ['own', 'credit'].includes(tk) ? tk : vs.includes('maybe') ? 'maybe' : KINDS.includes(tk) ? tk : 'maybe';
  }
  // Ben, 2026-12-30: the past 2 months unless chosen otherwise. Work has to be registered within 3 months,
  // and getting what is needed from a client takes time.
  const WHEN_DAYS = { w: 7, m: 31, m2: 61, m3: 92, y: 365 }, WHEN0 = 'm2';
  const WHEN = { w: 'Past week', m: 'Past month', m2: 'Past 2 months', m3: 'Past 3 months', y: 'Past year', any: 'Any time' };
  const EVERY = { off: 0, week: 7 * DAY, three: 3 * DAY };
  const MAX_ITEMS = 2000, SEEN_DAYS = 60, CARRY_DAYS = 3, UNREAD_TRIES = 3;
  const late = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('no answer')), ms))]);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const stat = (k, n = 1) => { try { PP_STATS.add(k, n); } catch (e) { /* no stats here */ } };
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } };
  const baseOf = u => FC.baseOf(hostOf(u) || String(u || '').toLowerCase());
  const tidy = s => String(s || '').replace(/["“”\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  const linkKey = u => { try { const x = new URL(u); x.hash = ''; for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ocid|msclkid)/i.test(k)) x.searchParams.delete(k); return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + (x.search || '')).toLowerCase(); } catch (e) { return String(u); } };
  const locked = (name, fn) => globalThis.navigator && navigator.locks ? navigator.locks.request(name, fn) : fn();

  // ================================================================ the clients
  async function clients() { return ((await FC.meta.get('vidCfg')) || {}).clients || []; }
  async function client(id) { return (await clients()).find(c => c.id === id) || null; }
  const change = fn => locked('pp-video-cfg', async () => {
    const cfg = (await FC.meta.get('vidCfg')) || {}, l = cfg.clients || [];
    const out = await fn(l);
    await FC.meta.set('vidCfg', { ...cfg, clients: Array.isArray(out) ? out : l });
    FC.touch('video'); if (FC.backupSoon) FC.backupSoon();
    return out;
  });
  // fn(client) changes one client.
  const edit = (id, fn) => change(async l => { const c = l.find(x => x.id === id); if (c) await fn(c); });
  async function add(name) {
    name = tidy(name);
    if (!name) return null;
    const had = (await clients()).find(c => c.name.toLowerCase() === name.toLowerCase());
    if (had) return had;
    const c = { id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, names: [name], acc: { ig: [], tt: [], fb: [], yt: [], x: [] }, not: [], ok: [], off: [], every: 'off', added: Date.now(), last: 0 };
    await change(l => { l.push(c); });
    stat('video.client');
    return c;
  }
  // Takes a client and its results away. Gives back what puts them back.
  async function remove(id) {
    const c = await client(id), res = await FC.meta.get('vidRes:' + id);
    await change(l => l.filter(x => x.id !== id));
    await FC.meta.del('vidRes:' + id);
    const clips = typeof PP_CLIPS !== 'undefined' ? await PP_CLIPS.removeAll(id) : null, look = typeof PP_SHELF !== 'undefined' ? await PP_SHELF.removeAll(id) : null;
    return async () => { if (clips) await clips(); if (look) await look(); await FC.meta.set('vidRes:' + id, res || { items: {} }); await change(l => { l.push(c); }); };
  }
  // What was typed for a network: "@name", "name" or a link. A link goes under its own network.
  // Nothing is asked here. find() below also looks up what the words alone can't tell.
  const isId = h => /^(?:\d+|UC[\w-]{22})$/.test(h);      // an account's number, not a name anyone writes
  const at = a => isId(a.h) ? a.name || a.h : '@' + a.h;
  const LINK = /^(?:https?:\/\/|(?:[\w-]+\.)*(?:instagram\.com|instagr\.am|tiktok\.com|facebook\.com|fb\.com|fb\.me|fb\.watch|youtube\.com|youtu\.be|x\.com|twitter\.com)(?:[/?]|$))/i;
  const asUrl = t => { try { return new URL(/^https?:/i.test(t) ? t : 'https://' + t); } catch (e) { return null; } };
  const plain = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
  function account(net, text) {
    let t = String(text || '').trim();
    if (!t) return null;
    const u = LINK.test(t) ? asUrl(t) : null;
    if (u ? isYt(u) : net === 'yt') { const r = ytRef(t); return r && r.path ? ytGuess(r.path) : null; }
    const site = (NETS.find(n => n[0] === net) || [])[2];
    if (u) {
      const h = hostOf(u.href), seg = u.pathname.split('/').filter(Boolean).map(plain), num = (/(\d{6,})$/.exec(seg[seg.length - 1] || '') || [])[1];
      // Facebook's other shapes of a page's link: /p/Name-123, /pages/Name/123 and /pages/category/Kind/Name-123.
      if (/(^|\.)(facebook|fb)\.com$/.test(h)) {
        if (seg[0] === 'groups') return null;
        if ((seg[0] === 'p' || seg[0] === 'pages') && num) t = 'https://www.facebook.com/profile.php?id=' + num;
      }
      if (/(^|\.)(x|twitter)\.com$/.test(h) && seg[0] === 'intent' && u.searchParams.get('screen_name')) t = 'https://x.com/' + u.searchParams.get('screen_name');
      // instagram.com/@name, x.com/@name and tiktok.com/name are all written by people.
      else if (/(^|\.)(instagram|facebook|x|twitter)\.com$/.test(h) && /^@/.test(seg[0] || '')) t = 'https://' + h + '/' + seg[0].slice(1);
      else if (/^(m\.)?tiktok\.com$/.test(h) && seg.length === 1 && /^[\w.]{2,24}$/.test(seg[0]) && !/^(t|explore|foryou|following|live|upload|search|login|about|discover|tag|music)$/i.test(seg[0])) t = 'https://www.tiktok.com/@' + seg[0];
    } else if (!/^@?[\w.\-]{1,60}$/.test(t)) return null;
    const a = PP_SOCIAL.fromTyped(t, site), own = a && NETS.find(n => n[2] === a.plat);
    if (!own) return null;
    const h = String(a.handle || '').replace(/^.*\//, '').replace(/^(@|profile )/, '');
    return h ? { net: own[0], h, url: a.url } : null;
  }

  // ---- YouTube (Ben, 2026-12-30). A channel has a number that never changes, a handle and a name, and old
  // links come in four shapes. youtube.com/user/abc and youtube.com/@abc can be two DIFFERENT channels, so a
  // link is always followed as it was written, and the channel it opens is shown by its name.
  const isYt = u => /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(hostOf(u.href));
  const YT_NOT = /^(watch|playlist|results|feed|hashtag|shorts|embed|live|v|post|clip|gaming|premium|account|redirect|about|t|howyoutubeworks|channel|c|user|music|movies|kids|oembed|feeds|signin|login|ads|creators|trending)$/i;
  // { path } the channel's page, { vid } one of its videos, or { q } words to look for.
  function ytRef(text) {
    const t = String(text || '').trim(), u = LINK.test(t) ? asUrl(t) : null;
    if (u) {
      const seg = u.pathname.split('/').filter(Boolean).map(plain), v = /youtu\.be$/.test(hostOf(u.href)) ? seg[0] : /^(shorts|embed|live|v)$/.test(seg[0] || '') ? seg[1] : u.searchParams.get('v');
      if (/^[\w-]{11}$/.test(v || '') && !/^@/.test(seg[0] || '')) return { vid: v };
      if (/^@./.test(seg[0] || '')) return { path: seg[0] };
      if (/^(channel|c|user)$/i.test(seg[0] || '') && seg[1]) return { path: seg[0].toLowerCase() + '/' + seg[1] };
      return seg[0] && !YT_NOT.test(seg[0]) ? { path: seg[0] } : null;
    }
    if (/^UC[\w-]{22}$/.test(t)) return { path: 'channel/' + t };
    const m = /^\/?(channel|c|user)\/([^/\s]+)\/?$/i.exec(t); if (m) return { path: m[1].toLowerCase() + '/' + m[2] };
    if (/^@?[\p{L}\p{N}_.\-·]{1,60}$/u.test(t)) return { path: '@' + t.replace(/^@/, '') };
    return /[\p{L}\p{N}]/u.test(t) ? { q: t.replace(/^@/, '').slice(0, 100) } : null;
  }
  const ytGuess = path => ({ net: 'yt', h: path.replace(/^.*\//, '').replace(/^@/, ''), url: 'https://www.youtube.com/' + path.split('/').map(encodeURIComponent).join('/').replace(/%40/g, '@') });
  const ytBase = () => globalThis.PP_SHELF_YT || 'https://www.youtube.com';
  async function ytGet(path, again) {
    const u = ytBase() + '/' + path;
    if (globalThis.PP_PACE && !(await PP_PACE.turn(u, 60000))) return { err: 'rest' };
    try { const r = await late(fetch(u, { credentials: 'omit' }), 25000); return r.ok ? { t: await late(r.text(), 25000) } : { err: r.status === 404 ? 'gone' : 'open', code: r.status }; } catch (e) { return again ? { err: 'open' } : ytGet(path, true); }   // a dropped connection is tried once more
  }
  const words = s => { try { return JSON.parse('"' + s + '"'); } catch (e) { return s; } };
  // The channel a page of YouTube belongs to: { cid, h, name }, or { err }.
  async function ytChannel(path) {
    const g = ytGuess(path), r = await ytGet(g.url.replace('https://www.youtube.com/', '')); if (r.err) return r;
    const cid = (/"externalId":"(UC[\w-]{22})"/.exec(r.t) || /channel_id=(UC[\w-]{22})/.exec(r.t) || /<link rel="canonical" href="[^"]*\/channel\/(UC[\w-]{22})/.exec(r.t) || [])[1];
    if (!cid) return { err: 'read' };
    const h = plain(words((/"vanityChannelUrl":"[^"]*?\/@([^"/]+)"/.exec(r.t) || [])[1] || '')), n = /"channelMetadataRenderer":\{"title":"((?:[^"\\]|\\.)*)"/.exec(r.t);
    return { cid, h: h || (path[0] === '@' ? path.slice(1) : ''), name: n ? words(n[1]).trim().slice(0, 100) : '' };
  }
  const ytAcc = c => ({ net: 'yt', h: c.h || c.cid, url: c.h ? ytGuess('@' + c.h).url : 'https://www.youtube.com/channel/' + c.cid, cid: c.cid, ...(c.name ? { name: c.name } : {}) });
  // Channels YouTube finds for a name, the first 5.
  async function ytSearch(q) {
    const r = await ytGet('results?sp=EgIQAg%253D%253D&search_query=' + encodeURIComponent(q)); if (r.err) return r;
    const out = [];
    for (const s of r.t.split('"channelRenderer":{"channelId":"').slice(1)) {
      const cid = (/^(UC[\w-]{22})"/.exec(s) || [])[1], b = s.slice(0, 12000), n = /"title":\{"simpleText":"((?:[^"\\]|\\.)*)"/.exec(b);
      if (!cid || out.some(x => x.cid === cid)) continue;
      out.push({ ...ytAcc({ cid, h: plain(words((/"(?:url|canonicalBaseUrl)":"\/@([^"/]+)"/.exec(b) || [])[1] || '')), name: n ? words(n[1]).trim().slice(0, 100) : '' }), subs: (/"([\d.,]+\s?[KMB]? subscribers?)"/.exec(b) || [])[1] || '' });
      if (out.length > 4) break;
    }
    return { list: out };
  }
  // Works out whose account was typed or pasted. { a } it is this one, { pick, q } one of these, or { why } not.
  async function find(net, text) {
    const t = String(text || '').trim(), u = LINK.test(t) ? asUrl(t) : null, done = (k, r) => { stat('video.find.' + k); return r; };
    if (u ? isYt(u) : net === 'yt') {
      const ref = ytRef(t); if (!ref) return done('none', { why: 'That YouTube link is not a channel or a video. Paste their channel\'s link, or type its name.' });
      let path = ref.path, q = ref.q;
      if (ref.vid) {
        const r = await ytGet('oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + ref.vid));
        let by = null; try { by = new URL(JSON.parse(r.t).author_url); } catch (e) { /* private, gone or no answer */ }
        const p = by && ytRef(by.href); if (!p || !p.path) return done('none', { why: 'YouTube does not say whose video that is. Paste their channel\'s link, or type its name.' });
        path = p.path;
      }
      if (path) {
        const c = await ytChannel(path); if (!c.err) return done('ok', { a: ytAcc(c) });
        // YouTube says 404 for a handle nobody has, and 500 for a short link nobody has.
        if (c.err !== 'gone' && !(c.code === 500 && !/^@|\//.test(path))) return done('wait', { a: { ...ytGuess(path), wait: 1 } });
        q = path.replace(/^.*\//, '').replace(/^@/, '');
        if (isId(q)) return done('none', { why: 'YouTube has no channel with that number.' });
      }
      const s = await ytSearch(q); if (s.err) return done('none', { why: 'YouTube did not answer just now. Try again in a minute, or paste their channel\'s link.' });
      return s.list.length ? done('pick', { pick: s.list, q }) : done('none', { why: 'YouTube has no channel called ' + q + '.' });
    }
    let a = account(net, t); if (a) return done('ok', { a });
    if (u && (PP_SOCIAL.isShort(u.href) || /\/share\//.test(u.pathname))) {
      const real = await PP_SOCIAL.unshort(u.href); a = real ? account(net, real) : null;
      return a ? done('ok', { a }) : done('none', { why: 'That short link does not show whose account it is. Open it, then paste the address of their profile.' });
    }
    if (u) return done('none', { why: /\/groups\//.test(u.pathname) ? 'That is a group, not an account.' : NETS.some(n => PP_SOCIAL.listed(hostOf(u.href)) === n[2]) || /twitter\.com$/.test(hostOf(u.href)) ? 'That link does not say whose account it is. Paste a link to their profile, or type their handle.' : 'That link is not on ' + NETS.map(n => n[1]).join(', ').replace(/, X$/, ' or X') + '.' });
    return done('none', { why: `“${t.slice(0, 60)}” is not a handle. Handles have no spaces. You can also paste a link to their profile.` });
  }
  const allHandles = c => NETS.flatMap(([net]) => ((c.acc || {})[net] || []).map(a => ({ ...a, net })));
  // The same handle on the networks where this client has none like it, to look at and add by hand.
  function moreAccounts(c) {
    const have = new Set(allHandles(c).map(a => a.net + '|' + a.h.toLowerCase())), out = [];
    const no = new Set(c.notAcc || []);
    for (const h of new Set(allHandles(c).filter(a => !isId(a.h) && a.h.length > 2).map(a => a.h.toLowerCase()))) {
      for (const [net, name, site] of NETS) {
        if (have.has(net + '|' + h) || no.has(net + '|' + h) || (net === 'x' && !/^\w{1,15}$/.test(h)) || (net === 'ig' && !/^[\w.]{1,30}$/.test(h))) continue;
        const go = PP_SOCIAL.ELSEWHERE.find(e => e[0] === site);
        if (go) out.push({ net, name, h, url: go[2](h) });
      }
    }
    return out.slice(0, 24);
  }

  // ================================================================ the searches
  // Google reads at most 32 words of a search, so long lists are cut into more searches.
  const NOT_SITES = NETS.map(n => '-site:' + n[2]).join(' ');
  const WORDS_MOST = 26;
  const wc = s => s.replace(/["()]/g, ' ').split(/[\s]+/).filter(w => w && w !== 'OR').length;
  function join(list, extra, most) {
    const room = WORDS_MOST - (extra ? wc(extra) : 0), out = [];
    let cur = [], n = 0;
    for (const x of list) { const k = wc(x); if (cur.length && n + k > room) { out.push(cur); cur = []; n = 0; } cur.push(x); n += k; }
    if (cur.length) out.push(cur);
    return (most ? out.slice(0, most) : out).map(g => (g.length > 1 ? '(' + g.join(' OR ') + ')' : g[0]) + (extra ? ' ' + extra : ''));
  }
  const uniq = l => [...new Map(l.filter(Boolean).map(x => [x.toLowerCase(), x])).values()];
  const cleanExtra = s => String(s || '').replace(/[()\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 10).join(' ').slice(0, 100);
  // [{ g, label, qs: ['...'] }]: the exact words, shown on the page. extra = words for this search only.
  function plan(c, extra = '') {
    const e = cleanExtra(extra), q = s => '"' + tidy(s) + '"';
    const names = uniq((c.names || []).map(tidy)), hs = uniq(allHandles(c).filter(a => !isId(a.h)).map(a => a.h));
    const ig = ((c.acc || {}).ig || []).map(a => a.h);
    const g = [
      { g: 'names', label: 'Names in articles', qs: join(names.map(q), e) },
      { g: 'handles', label: 'Handles', qs: join(hs.map(h => q('@' + h)), e) },
      // A page with "via NAME" also has NAME, so these two only bring the likely pages to the front:
      // one search each, however many names there are.
      { g: 'credit', label: 'Credit words', qs: join(names.flatMap(n => [q('video by ' + n), q('courtesy of ' + n), q('via ' + n)]).sort((a, b) => (/video by/.test(b) ? 1 : 0) - (/video by/.test(a) ? 1 : 0)), e, 1) },
      { g: 'embed', label: 'Embedded posts', qs: join([...names.map(n => q('post shared by ' + n)), ...ig.map(h => q('(@' + h + ')'))], e, 1) },
    ];
    return g.filter(x => x.qs.length);
  }
  // Each search site's address. Tests point it at a local page.
  function searchUrl(q, eng, when, page) {
    if (globalThis.PP_VIDEO_URL) return globalThis.PP_VIDEO_URL(q, eng, when, page);
    const full = q + ' ' + NOT_SITES, p = page || 0;
    if (eng === 'bing') {
      const d = Math.floor(Date.now() / DAY), n = WHEN_DAYS[when], f = { w: 'ex1:"ez2"', m: 'ex1:"ez3"' }[when] || (n ? 'ex1:"ez5_' + (d - n) + '_' + d + '"' : '');
      return 'https://www.bing.com/search?q=' + encodeURIComponent(full) + (f ? '&filters=' + encodeURIComponent(f) : '') + (p ? '&first=' + (p * 10 + 1) : '');
    }
    // 2 and 3 months go as two dates, the way Google's own "Custom range" does it.
    const mdy = t => { const x = new Date(t); return (x.getMonth() + 1) + '/' + x.getDate() + '/' + x.getFullYear(); };
    const tbs = /^[wmy]$/.test(when) ? 'qdr:' + when : WHEN_DAYS[when] ? encodeURIComponent('cdr:1,cd_min:' + mdy(Date.now() - WHEN_DAYS[when] * DAY) + ',cd_max:' + mdy(Date.now())) : '';
    return 'https://www.google.com/search?q=' + encodeURIComponent(full) + (tbs ? '&tbs=' + tbs : '') + (p ? '&start=' + p * 10 : '');
  }

  // ================================================================ reading a page
  const plainHtml = html => String(html || '').slice(0, 4e6).replace(/\\\//g, '/').replace(/\\u002[fF]/g, '/').replace(/\\u0026/g, '&').replace(/\\u003[cC]/g, '<').replace(/\\u003[eE]/g, '>').replace(/\\u0022|\\"/g, '"').replace(/&(?:amp;)+/g, '&').replace(/&quot;|&#34;/g, '"').replace(/&#0*64;|&commat;/g, '@').replace(/&#0?39;|&apos;|&rsquo;|&#8217;/g, "'").replace(/&nbsp;|&#160;/g, ' ');
  // The codes a page writes signs and letters with (&mdash; &#8221;), also written twice over (&amp;mdash;).
  const CODES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', shy: '', zwj: '', zwnj: '', mdash: '\u2014', ndash: '\u2013', minus: '\u2212', hellip: '\u2026', bull: '\u2022', middot: '\u00b7', lsquo: '\u2018', rsquo: '\u2019', sbquo: '\u201a', ldquo: '\u201c', rdquo: '\u201d', bdquo: '\u201e', laquo: '\u00ab', raquo: '\u00bb', copy: '\u00a9', reg: '\u00ae', trade: '\u2122', deg: '\u00b0', euro: '\u20ac', pound: '\u00a3', commat: '@', iexcl: '\u00a1', iquest: '\u00bf', szlig: '\u00df', oslash: '\u00f8', Oslash: '\u00d8', aelig: '\u00e6', AElig: '\u00c6', rarr: '\u2192', larr: '\u2190', sect: '\u00a7', times: '\u00d7', ...Object.fromEntries([['acute', '\u0301', 'aeiouyAEIOUY'], ['grave', '\u0300', 'aeiouAEIOU'], ['circ', '\u0302', 'aeiouAEIOU'], ['uml', '\u0308', 'aeiouyAEIOU'], ['tilde', '\u0303', 'anoANO'], ['cedil', '\u0327', 'cC'], ['ring', '\u030a', 'aA']].flatMap(([n, m, l]) => [...l].map(c => [c + n, (c + m).normalize('NFC')]))) };
  const plainWords = s => { let t = String(s || ''); for (let i = 0; i < 2 && /&[#\w]/.test(t); i++) t = t.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,8}));/gi, (m, h, d, n) => { if (n) return CODES[n] !== undefined ? CODES[n] : CODES[n.toLowerCase()] !== undefined && n === n.toUpperCase() ? CODES[n.toLowerCase()] : m; const c = h ? parseInt(h, 16) : +d; return c > 31 && c < 0x110000 && !(c >= 0xd800 && c < 0xe000) ? String.fromCodePoint(c) : ' '; }); return t; };
  // Words kept before 2026-12-31 can still hold such codes, also half of one where a quote was cut.
  const shown = s => plainWords(String(s || '').replace(/^\u2026(?:#?\d*|[a-z]{2,6});/, '\u2026').replace(/&#?\w{0,8}\u2026$/, '\u2026')).replace(/\s+/g, ' ').trim();
  const textOf = h => plainWords(h.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/[“”]/g, '"').replace(/’/g, "'").replace(/\s+/g, ' ');
  const flat = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/’/g, "'");
  const rx = s => flat(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const nameRe = n => new RegExp('(?<![\\p{L}\\p{N}])' + rx(n) + '(?![\\p{L}\\p{N}])', 'gu');
  // @harbor.light is not @harbor.light.tv: a dot followed by a letter belongs to the handle.
  const handleRe = h => new RegExp('(?<![\\w.])@' + rx(h) + '(?![\\w]|\\.\\w)', 'g');
  const sameH = (a, b) => String(a || '').replace(/^@/, '').toLowerCase() === String(b || '').replace(/^@/, '').toLowerCase();
  const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
  // The posts put on the page with the network's own embed code: [{ net, h: 'account' or '', id, url }].
  function embedsIn(h) {
    const out = [], put = (net, acc, id, url) => {
      const old = out.find(e => e.net === net && e.id === id);
      if (old) { if (!old.h && acc) old.h = acc; return; }
      out.push({ net, h: acc || '', id, url });
    };
    let m;
    // Instagram: the block names its account in "A post shared by Name (@handle)".
    const igRe = /data-instgrm-permalink=["']https?:\/\/(?:www\.)?instagram\.com\/(?:([\w.]+)\/)?(p|reel|reels|tv)\/([\w-]+)/gi;
    while ((m = igRe.exec(h))) {
      const to = h.slice(m.index, m.index + 12000), end = to.search(/<\/blockquote>/i), t = textOf(to.slice(0, end > 0 ? end : 6000).replace(/^[^>]*>/, ''));
      const who = /shared by[^@]{0,160}\(?@([\w.]{1,30})/i.exec(t);
      put('ig', (who && who[1].replace(/\.+$/, '')) || m[1] || '', m[3], 'https://www.instagram.com/' + m[2] + '/' + m[3] + '/');
    }
    const igF = /<iframe[^>]+instagram\.com\/(?:([\w.]+)\/)?(p|reel|reels|tv)\/([\w-]+)\/embed/gi;
    while ((m = igF.exec(h))) put('ig', m[1] || '', m[3], 'https://www.instagram.com/' + m[2] + '/' + m[3] + '/');
    // TikTok: the block's address has the account; the bare player only has the video's number.
    const ttRe = /cite=["']https?:\/\/(?:www\.)?tiktok\.com\/@([\w.\-]+)\/(?:video|photo)\/(\d+)/gi;
    while ((m = ttRe.exec(h))) put('tt', m[1], m[2], 'https://www.tiktok.com/@' + m[1] + '/video/' + m[2]);
    const ttF = /tiktok\.com\/(?:embed(?:\/v\d)?|player\/v\d)\/(\d{8,})/gi;
    while ((m = ttF.exec(h))) put('tt', '', m[1], '');
    // X: the last link in the block is the post itself.
    const xRe = /<blockquote[^>]+class=["'][^"']*twitter-(?:tweet|video)[^"']*["'][\s\S]{0,8000}?<\/blockquote>/gi;
    while ((m = xRe.exec(h))) { const l = [...m[0].matchAll(/(?:twitter|x)\.com\/(\w{1,15})\/status(?:es)?\/(\d+)/gi)].pop(); if (l) put('x', l[1], l[2], 'https://x.com/' + l[1] + '/status/' + l[2]); }
    // Facebook: the player's address holds the post's address.
    const fbRe = /facebook\.com\/plugins\/(?:video|post)\.php\?[^"'<>\s]*?href=([^&"'<>\s]+)/gi;
    const fb = u => { const url = dec(u), a = PP_SOCIAL.fromUrl(url); const n = (/(\d{8,})/.exec(url) || [])[1] || url; put('fb', a ? String(a.handle).replace(/^@/, '') : '', n, /^https?:/.test(url) ? url : ''); };
    while ((m = fbRe.exec(h))) fb(m[1]);
    const fbD = /class=["'][^"']*fb-(?:video|post)[^"']*["'][^>]*?data-href=["']([^"']+)/gi;
    while ((m = fbD.exec(h))) fb(m[1]);
    // YouTube: only the video's number, so its channel is asked for (whoPosted).
    const ytRe = /youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})(?![\w-])/gi;
    while ((m = ytRe.exec(h))) if (m[1] !== 'videoseries' && m[1] !== 'live_stream') put('yt', '', m[1], 'https://www.youtube.com/watch?v=' + m[1]);
    return out.slice(0, 40);
  }
  // A link on the page to one of the client's own posts (lp), or the embedded post whose account is not shown (up).
  function linkedPost(h, hs, unknown) {
    const o = {}; if (unknown && /^https?:/.test(unknown.url || '')) o.up = unknown.url;
    if (typeof PP_CLIPS === 'undefined') return o;
    for (const m of h.matchAll(/href=["'](https?:\/\/[^"']{8,400})["']/gi)) {
      if (!/instagram|tiktok|facebook|youtu|twitter|\/\/(?:www\.)?x\.com/i.test(m[1])) continue;
      const u = m[1].replace(/&amp;/g, '&'), p = PP_CLIPS.postOf(u); if (!p || !p.post) continue;
      const w = PP_SOCIAL.fromUrl(u), at0 = w ? String(w.handle).replace(/^@/, '') : ((/(?:instagram|facebook)\.com\/([\w.]+)\//i.exec(u)) || [])[1];
      if (at0 && hs.some(a => a.net === p.net && sameH(a.h, at0))) { o.lp = p.url; o.lw = '@' + at0; break; }
    }
    return o;
  }
  // First publication (Ben, 2026-12-30): the client's own post a page took the video from, to open and
  // cross check. Put in by you, else the earliest of: the post embedded there, a link to it there, the
  // video whose picture found the page. Never a guess: null when none of these is known.
  function firstPub(x, clips) {
    const day = u => { const d = typeof PP_POSTDATE !== 'undefined' ? PP_POSTDATE.fromLink(u) : null; return d ? d.ms : 0; }, V = clips || [], of = u => { const p = typeof PP_CLIPS !== 'undefined' ? PP_CLIPS.postOf(u) : null; return p; };
    const mk = (url, how, who) => { const p = of(url), v = p && V.find(c => c.net === p.net && c.post && c.post === p.post); return { url, how, net: p ? p.net : '', who: who || (v && v.who ? '@' + String(v.who).replace(/^@/, '') : ''), at: (v && v.pub) || day(url) || 0 }; };
    if (x.fp) return { ...mk(x.fp, 'hand'), more: 0 };
    const l = []; if (x.post) l.push(mk(x.post, 'embed', x.who)); if (x.lp) l.push(mk(x.lp, 'link', x.lw));
    const P = Object.entries(x.pics || {}).sort((a, b) => (b[1].v === 'same') - (a[1].v === 'same') || b[1].pct - a[1].pct), same = P.filter(p => p[1].v === 'same');
    for (const id of new Set((same.length ? same : P.slice(0, 1)).map(([k]) => k.split(':')[0]))) { const v = V.find(c => c.id === id); if (v && v.url && !l.some(q => q.url === v.url)) l.push(mk(v.url, 'picture')); }
    if (!l.length) return null;
    const d = l.filter(q => q.at).sort((a, b) => a.at - b.at)[0] || l[0];
    return { ...d, more: l.length - 1 };
  }
  const PLAYER = /<video[\s>]|jwplayer|jwplatform|brightcove|players\.brightcove|cdn\.jwplayer|connatix|vidible|dailymotion\.com\/(?:embed|player)|player\.vimeo\.com|streamable\.com\/[eo]\/|rumble\.com\/embed|"@type"\s*:\s*"VideoObject"|property=["']og:video/i;
  const BEFORE = /(?:video|footage|clip|film(?:ed)?|recorded|shot|captured|credit(?:ed|s)?|courtesy|via|source|photo|images?|shared|posted|uploaded|tiktok|instagram|facebook|youtube|twitter|h\/t)(?:\s+(?:by|of|to|from|on|user|creator|page|channel))*[\s:|/\-–—("']*(?:@[\w.]+[\s/,)]*)?$/i;
  const AFTER = /^["')\s]*(?:\(@[\w.]+\)|(?:\/|\||via|on|,|-|–)\s*(?:instagram|tiktok|facebook|youtube|twitter|x\b|storyful|viralhog|jukin|newsflare|reuters|ap\b))/i;
  // What the page shows of this client. ytWho(id) answers with the channel of a YouTube video.
  async function readPage(html, url, c, ytWho) {
    const h = plainHtml(html), text = textOf(h), low = flat(text), hs = allHandles(c);
    const meta = p => { const a = new RegExp('<meta[^>]+(?:property|name)=["\']' + p + '["\'][^>]*?content=(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(h) || new RegExp('<meta[^>]+content=(?:"([^"]*)"|\'([^\']*)\')[^>]*?(?:property|name)=["\']' + p + '["\']', 'i').exec(h); return a ? plainWords(a[1] || a[2] || '').trim() : ''; };
    const out = { title: (meta('og:title') || textOf((/<title[^>]*>([\s\S]{1,400}?)<\/title>/i.exec(h) || [])[1] || '')).trim().slice(0, 200), pic: '', pub: typeof PP_WATCH !== 'undefined' ? PP_WATCH.articleDay(html) || urlDay(url) : 0 };
    try { const p = meta('og:image') || meta('twitter:image'); if (p) out.pic = new URL(p, url).href; } catch (e) { /* no picture */ }
    // Where the client is named, best place first: next to credit words, else the first.
    const hits = [];
    const look = (re, what, term) => { for (const m of low.matchAll(re)) { const b = low.slice(Math.max(0, m.index - 60), m.index), a = low.slice(m.index + m[0].length, m.index + m[0].length + 60); hits.push({ what, term, at: m.index, n: m[0].length, cr: what === 'handle' || BEFORE.test(b) || AFTER.test(a) }); if (hits.length > 60) break; } };
    for (const n of c.names || []) look(nameRe(n), 'name', n);
    for (const a of hs) look(handleRe(a.h), 'handle', '@' + a.h);
    // flat() can change the length of odd letters, so the words are quoted from the flat text's place
    // only when both texts are the same length.
    const src = low.length === text.length ? text : low;
    const quote = x => { if (!x) return ''; const f = Math.max(0, x.at - 70), t = Math.min(src.length, x.at + x.n + 60); return (f ? '…' : '') + src.slice(f, t).trim() + (t < src.length ? '…' : ''); };
    const best = hits.find(x => x.cr) || hits[0];

    const embeds = embedsIn(h);
    let unknown = null, yt = 0;
    for (const e of embeds) {
      let who = e.h, name = '';
      if (e.net === 'yt' && ((c.acc || {}).yt || []).length + (c.names || []).length && yt++ < 6) { const w = await ytWho(e.id).catch(() => null); if (w) { who = w.h; name = w.name; e.h = w.h || w.name; } }
      const mine = who && ((c.acc || {})[e.net] || []).find(a => sameH(a.h, who) || (a.cid && String(who).endsWith(a.cid)));
      const byName = !mine && e.net === 'yt' && name && (c.names || []).some(n => flat(n) === flat(name));
      if (mine || byName) return { ...out, kind: 'embed', net: e.net, who: mine ? at(mine) : name, post: e.url, term: mine ? at(mine) : name, pic: out.pic || (e.net === 'yt' ? 'https://i.ytimg.com/vi/' + e.id + '/hqdefault.jpg' : ''), quote: quote(best) };
      if (!who && !unknown) unknown = e;
    }
    // Pages about someone else with the same name: your "Leave out pages with" words.
    if ((c.not || []).some(w => tidy(w) && nameRe(w).test(low))) return { ...out, kind: 'words' };
    if (!best) return { ...out, kind: 'none' };
    const linked = hs.map(a => ({ a, m: new RegExp('href=["\'][^"\']*(?:' + { ig: 'instagram\\.com/', tt: 'tiktok\\.com/@', fb: 'facebook\\.com/', yt: 'youtube\\.com/(?:@|c/|channel/)?', x: '(?:twitter|x)\\.com/' }[a.net] + ')' + rx(a.h) + '(?=[/"\'?])[^"\']*', 'i').exec(h) })).find(x => x.m);
    const o = { ...out, term: best.term, quote: quote(best), un: unknown ? unknown.net : '', link: linked ? linked.a.net : '', ...linkedPost(h, hs, unknown) };
    if (best.cr || linked) return { ...o, kind: PLAYER.test(h) ? 'own' : 'credit' };
    return { ...o, kind: 'name', player: PLAYER.test(h) ? 1 : 0 };
  }
  // The channel of a YouTube video, from YouTube's public answer. Kept, so each is asked once.
  const YT = new Map();
  async function ytWho(id) {
    if (YT.has(id)) return YT.get(id);
    const u = 'https://www.youtube.com/watch?v=' + id;
    if (globalThis.PP_PACE && !(await PP_PACE.turn(u, 60000))) return null;
    const i = await PP_SOCIAL.publicInfo(u);
    const w = i && i.acct ? { h: String(i.acct.handle || '').replace(/^@/, ''), name: i.acct.name || '' } : null;
    if (w) YT.set(id, w);
    return w;
  }

  // ================================================================ results
  const EMPTY = () => ({ items: {}, seen: {}, runs: [] });
  async function results(id) { return { ...EMPTY(), ...((await FC.meta.get('vidRes:' + id)) || {}) }; }
  const resChange = (id, fn) => locked('pp-video-res', async () => {
    const r = await results(id), out = await fn(r);
    const cut = Date.now() - SEEN_DAYS * DAY;
    for (const [k, t] of Object.entries(r.seen)) if ((t[0] || t) < cut) delete r.seen[k];
    const keys = Object.keys(r.items);
    if (keys.length > MAX_ITEMS) for (const k of keys.filter(x => r.items[x].st === 'removed').sort((a, b) => r.items[a].at - r.items[b].at).slice(0, keys.length - MAX_ITEMS)) { r.seen[k] = [Date.now(), 'removed']; delete r.items[k]; }
    r.runs = r.runs.slice(-200);
    await FC.meta.set('vidRes:' + id, r);
    return out;
  });
  // Stolen, Licensed, Remove, or back to new. Gives back an undo.
  async function answer(id, keys, st) {
    const was = {};
    await resChange(id, r => { for (const k of [].concat(keys)) { const x = r.items[k]; if (!x) continue; was[k] = [x.st, x.ansAt || 0]; x.st = st; if (st === 'new') delete x.ansAt; else x.ansAt = Date.now(); } });
    stat('video.ans.' + st, Object.keys(was).length);
    FC.touch('video'); if (FC.backupSoon) FC.backupSoon();
    return async () => { await resChange(id, r => { for (const [k, [s, at]] of Object.entries(was)) if (r.items[k]) { r.items[k].st = s; if (at) r.items[k].ansAt = at; else delete r.items[k].ansAt; } }); FC.touch('video'); };
  }

  // ================================================================ your lists (Ben, 2026-12-30: "this can read all our lists from it too right?")
  // Whose post a social result is: the account looked up or put in for it, else the one its link shows.
  const acctOf = x => !PP_SOCIAL.isSocial(x.site) ? null : x.ac || PP_SOCIAL.fromUrl(x.url);
  // A search, a tag or a feed on a social network: many accounts' posts, so no one account's page.
  function listPage(url) {
    let u; try { u = new URL(url); } catch (e) { return false; }
    if (!PP_SOCIAL.isSocial(hostOf(url))) return false;
    const p = u.pathname.toLowerCase();
    return /^\/(search|explore|results|hashtag|tag|tags|discover|trending|feed|topics?|home)(\/|$)/.test(p) || /^\/(watch|i|reel|music|gaming)\/(hashtag|topic|search|trending|events|live|explore|audio)(\/|$)/.test(p) || /^\/i\/(trending|events|topics)\b/.test(p) || /^\/?$/.test(p) || /^\/watch\/search/.test(p);
  }
  // Is it one of the client's own accounts? The same network and the same handle, or the same YouTube channel.
  const bareH = h => String(h || '').replace(/^.*\//, '').replace(/^(@|profile )/, '').toLowerCase();
  function isTheirs(c, a) {
    const net = a && (NETS.find(n => n[2] === a.plat) || [])[0];
    return !!net && ((c.acc || {})[net] || []).some(m => (a.cid && m.cid ? a.cid === m.cid : bareH(m.h) === bareH(a.handle)) || (m.cid && bareH(a.handle) === m.cid.toLowerCase()));
  }
  // Looks up who posted a social result when its link does not show it: YouTube's channel, the network's
  // public answer, then the post's own page. { a } or { why } ('rest' = that network is left alone now).
  async function lookAcct(id, k) {
    const x = (await results(id)).items[k]; if (!x || !PP_SOCIAL.isSocial(x.site)) return { why: 'none' };
    if (listPage(x.url)) return { why: 'list' };
    let a = null, why = 'none', more = {};
    try {
      // "Name (@handle) / X": the title of the post names who posted it.
      const m = /^[^"\u201c:]{0,70}\(@([\w.\-]{2,40})\)/.exec(shown(x.title));
      if (PP_SOCIAL.xIdOf(x.url)) {        // X says who really posted it, and whose post it is when it is a repost
        const r = await PP_SOCIAL.xWho(x.url); if (r.state === 'ok') { a = r.acct; more = { cap: r.cap || '', rp: r.orig ? { kind: 'repost', orig: r.orig, origPost: r.origPost } : null }; } else why = 'rest';
        if (!a && !acctOf(x) && m) a = PP_SOCIAL.fromTyped('@' + m[1], x.site);
      } else if (m && !/youtu/.test(x.site)) a = PP_SOCIAL.fromTyped('@' + m[1], x.site);
      else if (isYt(new URL(x.url))) { const r = await find('yt', x.url); if (r.a && !r.a.wait) { a = PP_SOCIAL.fromUrl(r.a.url); if (a) { a.cid = r.a.cid; if (r.a.name) a.name = r.a.name; } } else if (r.a) why = 'rest'; }
      else {
        let url = x.url; if (PP_SOCIAL.isShort(url)) { const real = await PP_SOCIAL.unshort(url); if (real) { url = real; a = PP_SOCIAL.fromUrl(real); } }
        if (!a && PP_SOCIAL.hasPublic(url)) { if (globalThis.PP_PACE && !(await PP_PACE.turn(url, 60000))) why = 'rest'; else { const r = await PP_SOCIAL.publicInfo(url); a = r && r.acct; if (r && r.post) more.cap = r.post.caption; } }
        if (!a && why !== 'rest') { const p = await PP_CHECKS.readPage({ url, img: '' }).catch(() => null); if (p && p.paced) why = 'rest'; else { const r = p && p.ok && PP_SOCIAL.fromTags(p.soc, p.url || url); a = r && r.acct; if (r && r.post && r.post.caption) more.cap = r.post.caption; } }
      }
    } catch (e) { console.warn('PageProof account of a post:', e); }
    stat('video.acct.' + (a ? 'ok' : why));
    if (a && !NETS.some(n => n[2] === a.plat) && !PP_SOCIAL.isSocial(a.plat)) a = null;
    await saveAcct(id, k, a, more);
    return a ? { a } : { why };
  }
  // a: the account, null = looked and not found, undefined = take it off. more: { cap, rp, tab, hand }.
  async function saveAcct(id, k, a, more = {}) {
    let was = null;
    await resChange(id, r => { const x = r.items[k]; if (!x) return; was = x.ac || null; if (a) x.ac = { key: a.key, handle: a.handle, url: a.url, plat: a.plat, kind: a.kind, ...(a.name ? { name: a.name } : {}), ...(a.cid ? { cid: a.cid } : {}) }; else if (a === undefined) delete x.ac; x.acAt = Date.now(); if (more.tab) x.acTab = Date.now(); if (more.hand && x.ac) x.ac.hand = 1; if (more.cap) x.cap = String(more.cap).slice(0, 300); if (more.rp) x.rp = more.rp; else if (more.rp === null) delete x.rp; });
    return was;
  }
  // The same lists All copies uses. Approved sites and accounts: for every client, for the photo client of
  // the same name, and on the video client's own card.
  async function approvals(c) {
    const ph = await FC.DB.get('clients', c.name).catch(() => null), own = new Set([...(c.ok || []), ...((ph && ph.licensed) || [])].map(s => FC.baseOf(s)));
    const okA = new Set((c.okAcc || []).map(a => a.key));
    return (site, url, x) => {
      // On social media only the account counts, never the whole network (Ben, 2026-12-31).
      if (PP_SOCIAL.isSocial(site)) { const a = acctOf(x || { site, url }); return !!a && (okA.has(a.key) || !!FC.acctApproved(a, ph)); }
      try { if (RS_LISTS.isAllowed(site, url)) return true; } catch (e) { /* lists not loaded */ }
      return own.has(FC.baseOf(site));
    };
  }
  const isHid = (site, url, x) => { try { return FC.hiddenCopy({ site, url, acct: acctOf(x || { site, url }) }, RS_LISTS.hidden); } catch (e) { return false; } };
  const badKind = site => { const b = typeof PP_BAD !== 'undefined' && !PP_SOCIAL.isSocial(site) ? PP_BAD.of(site) : null; return b || null; };
  const badReady = sites => typeof PP_BAD !== 'undefined' ? late(PP_BAD.prepare(sites), 15000).catch(() => {}) : null;
  let listsAt = 0, listsP = null;
  try { api.storage.onChanged.addListener(ch => { if (ch.rsHidden || ch.rsAllowed || ch.rsStolen) listsAt = 0; }); } catch (e) { /* no storage events here */ }
  // Read at most once a minute, or right after one of them changed.
  function listsReady() {
    if (Date.now() - listsAt < 60000) return Promise.resolve();
    if (!listsP) { const t = Date.now(); listsP = (async () => { await RS_LISTS.load(); await RS_STOLEN.load(); await RS_STOLEN.indexReady(); listsAt = t; })().catch(e => console.warn('PageProof lists:', e)).finally(() => { listsP = null; }); }
    return late(listsP, 12000).catch(() => {});
  }
  // What the lists say about pages still to answer: Map(page -> { out, bad, n }). out = why it is left
  // out (hidden, ok, known, adult, spam, country), n = links stolen before on that site, bad = a warning.
  // Worked out when shown, so a change to a list works straight away and nothing is lost. A page you
  // marked Stolen or Licensed is never looked at here, so it always stays.
  async function sift(c, items) {
    const out = new Map(), l = Object.values(items).filter(x => x.st === 'new' && !(x.hand && !x.listed));
    if (!l.length) return out;
    await listsReady(); await badReady(l.map(x => x.site));
    const okd = await approvals(c), K = RS_STOLEN.index(), shownC = await FC.shownCountries(), pursue = await FC.pursueSites();
    try { await FC.goneLoad(); } catch (e) { /* not known yet */ }
    const spam = FC.spamMarks(l.map(x => ({ id: x.k, site: x.site, url: x.url, status: 'new', use: PP_SOCIAL.isSocial(x.site) ? 'social' : 'page' })));
    for (const x of l) {
      const soc = PP_SOCIAL.isSocial(x.site), a = acctOf(x), b = badKind(x.site), o = {};
      if (isHid(x.site, x.url, x)) o.out = 'hidden'; else if (a && isTheirs(c, a)) o.out = 'own'; else if (okd(x.site, x.url, x)) o.out = 'ok'; else if (K.pages.has(FC.pageKey(x.url))) o.out = 'known';
      else if (b && (b.kind === 'adult' || b.kind === 'gamble')) o.out = 'adult'; else if (soc && listPage(x.url)) o.out = 'list'; else if (soc && x.rp && x.rp.kind !== 'quote') o.out = 'repost'; else if (spam.has(x.k)) o.out = 'spam'; else if (!soc && FC.countryHides(x.site, shownC, pursue)) o.out = 'country';
      if (b) o.bad = b;
      const n = a ? K.accts.get(a.key) || 0 : soc ? 0 : K.sites.get(x.site) || 0; if (n) o.n = n;
      if (o.out || o.bad || o.n) out.set(x.k, o);
    }
    return out;
  }
  // A client's pages without the ones the lists leave out.
  async function visible(c, items) { const S = await sift(c, items); return Object.fromEntries(Object.entries(items).filter(([k]) => !(S.get(k) || {}).out)); }
  // when: pages published before that many days ago are left out. A page with no date is always counted.
  const inTime = (x, when) => !x.pub || !WHEN_DAYS[when] || x.pub >= Date.now() - WHEN_DAYS[when] * DAY;
  const countKinds = (items, when) => { const n = { all: 0 }; for (const x of Object.values(items)) if (x.st === 'new' && inTime(x, when)) { n.all++; n[x.kind] = (n[x.kind] || 0) + 1; } return n; };

  // ================================================================ one search
  // One at a time over all of PageProof (a browser lock). It lives in the page that started it; if
  // that page closes, another PageProof page carries it on from where it was.
  const RUN_KEY = 'vidRun', STOP_KEY = 'vidStop', LIVE = 'pageproof-video-live', TEXT_KEY = 'ppLastText';
  let RUN = null;
  async function runInfo() { return (await api.storage.local.get(RUN_KEY).catch(() => ({})))[RUN_KEY] || null; }
  async function isLive() {
    if (RUN && !RUN.end) return true;
    try { return (await navigator.locks.query()).held.some(l => l.name === LIVE); } catch (e) { const r = await runInfo(); return !!(r && !r.end && Date.now() - r.beat < 90000); }
  }
  async function stop() { if (RUN && !RUN.end) RUN.stop = true; await api.storage.local.set({ [STOP_KEY]: Date.now() }).catch(() => {}); stat('video.stopped'); }
  const freshRun = c => ({ id: c.id, client: c.name, start: Date.now(), beat: Date.now(), end: 0, tasks: [], queue: [], src: {}, read: 0, total: 0, got: {}, left: {}, waitUntil: 0, why: '' });
  // Starts a search. opts: { extra, when, by }. Gives back null when one is already going.
  async function start(id, opts = {}) {
    const c = await client(id);
    if (!c) return null;
    const off = new Set(c.off || []), r = freshRun(c);
    r.extra = cleanExtra(opts.extra); r.when = WHEN[opts.when] ? opts.when : WHEN0; r.by = opts.by || 'you';
    for (const g of plan(c, r.extra)) if (!off.has(g.g)) for (const q of g.qs) for (const e of ENGINES) r.tasks.push({ e, g: g.g, q, p: 0, s: '' });
    if (!r.tasks.length) return null;
    return go(r);
  }
  // Carries on a search that could not finish (a robot check, Stop, or a closed page).
  async function carryOn(id, by) {
    const c = await client(id);
    if (!c || !c.pend) return null;
    const r = { ...freshRun(c), ...c.pend, start: Date.now(), beat: Date.now(), end: 0, why: '', by: by || 'you', carried: 1 };
    for (const t of r.tasks) if (t.s !== 'done') t.s = '';
    return go(r);
  }
  // "Read the next pages": the search sites had more than the first page.
  async function nextPages(id) {
    const c = await client(id), last = c && c.lastRun;
    if (!last || !last.more || !last.more.length) return null;
    const r = freshRun(c);
    r.extra = last.extra; r.when = last.when; r.by = 'you'; r.next = 1;
    r.tasks = last.more.map(t => ({ e: t.e, g: t.g, q: t.q, p: t.p + 1, s: '' }));
    return go(r);
  }
  async function go(r) {
    if (RUN && !RUN.end) return null;
    if (!globalThis.navigator || !navigator.locks) return work(r);
    return navigator.locks.request(LIVE, { ifAvailable: true }, l => l ? work(r) : null);
  }
  // A search whose page was closed carries on in the PageProof page that is open (or opens next).
  async function resume() {
    const r = await runInfo();
    if (!r || r.end || (RUN && !RUN.end) || await isLive() || Date.now() - r.beat > CARRY_DAYS * DAY) return null;
    if (!(await client(r.id))) { await api.storage.local.remove(RUN_KEY); return null; }
    stat('video.resumed');
    for (const t of r.tasks) if (t.s === 'now') t.s = '';
    return go({ ...r, stop: false, waitUntil: 0 });
  }

  async function work(r) {
    RUN = r;
    const c = await client(r.id), t0 = Date.now();
    if (!c) { r.end = Date.now(); return r; }
    const gone = async () => { if (!r.stop) { const s = (await api.storage.local.get(STOP_KEY).catch(() => ({})))[STOP_KEY] || 0; if (s > t0) r.stop = true; } return !!r.stop; };
    const save = async () => { r.beat = Date.now(); await api.storage.local.set({ [RUN_KEY]: { ...r } }).catch(() => {}); };
    await save();
    const tick = setInterval(save, 15000);
    if (typeof PP_SELF !== 'undefined' && PP_SELF.ran) PP_SELF.ran('video');
    await listsReady();
    const okd = await approvals(c), stolen = RS_STOLEN.index().pages;
    const res0 = await results(r.id), had = new Set(r.queue.map(q => linkKey(q.url)));
    let searching = true;
    const miss = k => { r.left[k] = (r.left[k] || 0) + 1; };
    const take = (links, t) => {
      const from = t.e + ':' + t.g + ':' + t.p;
      let n = 0;
      for (let l of links) {
        if (FC.cleanLink) l = FC.cleanLink(l);
        const k = linkKey(l.url), site = hostOf(l.url);
        if (!site) continue;
        const s = r.src[k] || (r.src[k] = []); if (!s.includes(from)) s.push(from);
        if (had.has(k)) continue;
        had.add(k);
        const it = res0.items[k];
        if (it && it.kind !== 'unread') { miss(it.st === 'new' ? 'listed' : 'answered'); continue; }
        if (it && it.st !== 'new') { miss('answered'); continue; }
        if (res0.seen[k]) { miss('seen'); continue; }
        if (PP_SOCIAL.isSocial(site)) { miss('social'); continue; }
        if (isHid(site, l.url)) { miss('hidden'); continue; }
        if (okd(site, l.url)) { miss('ok'); continue; }
        if (stolen.has(FC.pageKey(l.url))) { miss('known'); continue; }
        const b = badKind(site); if (b && (b.kind === 'adult' || b.kind === 'gamble')) { miss('adult'); continue; }
        r.queue.push({ url: l.url, title: l.title || '' }); r.total++; n++;
      }
      return n;
    };
    // ---- the search sites, each at its own pace
    const lane = async eng => {
      for (const t of r.tasks.filter(x => x.e === eng && x.s !== 'done')) {
        if (await gone()) return;
        if (await FC.textResting(eng)) { t.s = 'rest'; continue; }
        await gap(eng, r, gone);
        if (await gone()) return;
        t.s = 'now'; await save();
        const o = await readSearch(searchUrl(t.q, eng, r.when, t.p), eng);
        try { PP_STATS.ran(eng); } catch (e) { /* no stats */ }
        if (!o || (!o.robot && !o.links.length && !o.none)) {
          // Opened, but nothing on it could be read: never counted as "nothing found".
          t.s = 'odd'; stat('video.odd.' + eng); await odd(eng, true); await save(); continue;
        }
        if (o.robot) {
          t.s = 'rest'; stat('video.robot.' + eng);
          const until = await FC.restText(eng, 'video');
          try { PP_STATS.pause(eng, 'robot', { ms: until - Date.now(), job: 'video-text' }); if (PP_STATS.restLog) PP_STATS.restLog({ src: eng, why: 'robot', where: 'video', how: o.how, path: o.path, top: o.top }); } catch (e) { /* no stats */ }
          await save(); continue;
        }
        t.s = 'done'; t.n = o.links.length; t.more = o.more === true && t.p < 4;
        stat('video.search.' + eng); stat('video.links.' + eng, t.n); await odd(eng, false);
        await badReady(o.links.map(l => hostOf(l.url)));
        t.fresh = take(o.links, t);
        await save();
      }
    };
    // ---- the pages, while the search sites wait their turn
    const reader = async () => {
      for (;;) {
        if (await gone()) return;
        const q = r.queue.find(x => !x.on);
        if (!q) { if (!searching) return; await sleep(400); continue; }
        q.on = 1;
        const how = await onePage(c, q).catch(e => { console.warn('PageProof video search page:', e); return 'unread'; });
        r.queue = r.queue.filter(x => x !== q); r.read++;
        if (KINDS.includes(how)) r.got[how] = (r.got[how] || 0) + 1; else miss(how);
        await save();
      }
    };
    for (const q of r.queue) delete q.on;
    try {
      await Promise.all([Promise.all(ENGINES.map(lane)).finally(() => { searching = false; }), reader(), reader(), reader()]);
    } catch (e) { r.why = String(e && e.message || e).slice(0, 120); console.warn('PageProof video search:', e); }
    finally {
      clearInterval(tick);
      for (const q of r.queue) delete q.on;
      for (const t of r.tasks) if (t.s === 'now') t.s = '';
      r.waitUntil = 0;
      const open = r.tasks.filter(t => t.s !== 'done');
      r.why = r.stop ? 'stopped' : open.some(t => t.s === 'rest') ? 'robot' : open.some(t => t.s === 'odd') ? 'odd' : r.why;
      r.end = Date.now();
      try { PP_STATS.time('video.step', Date.now() - t0); } catch (e) { /* no stats */ }
      stat('video.run'); for (const k of KINDS) if (r.got[k]) stat('video.' + k, r.got[k]);
      await save();
      const sum = { at: r.end, start: r.start, by: r.by, extra: r.extra, when: r.when, why: r.why, read: r.read, got: r.got, left: r.left,
        tasks: ENGINES.map(e => { const l = r.tasks.filter(t => t.e === e); return { e, n: l.length, done: l.filter(t => t.s === 'done').length, rest: l.filter(t => t.s === 'rest').length, odd: l.filter(t => t.s === 'odd').length, links: l.reduce((a, t) => a + (t.n || 0), 0) }; }).filter(x => x.n),
        more: r.tasks.filter(t => t.s === 'done' && t.more).map(({ e, g, q, p }) => ({ e, g, q, p })) };
      await edit(r.id, x => {
        x.lastRun = sum; x.lastTry = r.end;
        if (open.length || r.queue.length) x.pend = { tasks: r.tasks, queue: r.queue, extra: r.extra, when: r.when, src: r.src, next: r.next, ms: (r.ms || 0) + r.end - t0, read: r.read, total: r.total, got: r.got, left: r.left, at: (c.pend && r.carried && c.pend.at) || r.end, auto: r.why === 'robot' };
        else { delete x.pend; if (!r.next) x.last = r.end; }
      });
      await resChange(r.id, x => { 
        // Stats (Ben, 2026-12-30: "Build in stats that help us determine if it works and what would
        // help too"): which searches listed each page, and what became of this run.
        for (const [k, l] of Object.entries(r.src || {})) if (x.items[k]) x.items[k].src = [...new Set([...(x.items[k].src || []), ...l])].slice(0, 40);
        x.runs.push({ at: sum.at, by: sum.by, why: open.length || r.queue.length ? sum.why || 'left' : '', carried: r.carried ? 1 : 0, next: r.next ? 1 : 0, ms: (r.ms || 0) + r.end - t0, n: r.tasks.length, robot: open.filter(t => t.s === 'rest').length, odd: open.filter(t => t.s === 'odd').length, read: sum.read, got: sum.got, left: sum.left });
      });
      FC.touch('video');
    }
    return r;
  }
  // The wait before a search: Google 45 to 90 seconds since the last Google text search of any
  // PageProof page, Bing 6 to 10.
  async function gap(eng, r, gone) {
    const st = eng === 'google' ? (await api.storage.local.get(TEXT_KEY).catch(() => ({})))[TEXT_KEY] || 0 : gap.bing || 0;
    const wait = globalThis.PP_VIDEO_GAP != null ? globalThis.PP_VIDEO_GAP : eng === 'google' ? 45000 + Math.random() * 45000 : 6000 + Math.random() * 4000;
    const end = Math.min(Date.now(), st) + wait;
    if (eng === 'google' && end > Date.now()) r.waitUntil = end;
    while (Date.now() < end && !(await gone())) await sleep(Math.min(1000, Math.max(20, end - Date.now())));
    if (eng === 'google') { r.waitUntil = 0; await api.storage.local.set({ [TEXT_KEY]: Date.now() }).catch(() => {}); } else gap.bing = Date.now();
  }
  async function readSearch(url, eng) {
    let tab = null;
    try {
      tab = await PP_SOCIAL.openQuiet(url, 25000, 'video search');
      await sleep(globalThis.PP_VIDEO_GAP != null ? 100 : 1200);
      const [x] = await late(api.scripting.executeScript({ target: { tabId: tab.id }, func: PP_WATCH.readResultsInTab, args: [eng] }), 150000);
      return (x && x.result) || null;
    } catch (e) { return null; } finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
  }
  // Early warning: a search site's page that opens but can't be read, several times in a row.
  async function odd(eng, bad) {
    const o = (await api.storage.local.get('vidOdd').catch(() => ({}))).vidOdd || {};
    if (!bad && !o[eng]) return;
    o[eng] = bad ? (o[eng] || 0) + 1 : 0;
    await api.storage.local.set({ vidOdd: o }).catch(() => {});
  }

  // One listed page: read it, put it with the results. Answers with its kind (or why it was left out).
  // ---- the right page (Ben, 2026-12-30: a 2007 story was listed because a link to today's story showed the
  // video's picture on it). When every place a picture shows on a page is a link to another page of the
  // same website, the picture belongs to that other page. Answers { url } then, { own: 1 } when it is the
  // page's own picture, {} when it is not in the page's code (nothing can be said).
  const picPath = u => { try { const p = decodeURIComponent(new URL(u).pathname).toLowerCase(); return p.length > 8 ? p : ''; } catch (e) { return ''; } };
  function belongs(html, base, pics) {
    const want = new Set(pics.filter(u => /^https?:/.test(u || '')).map(picPath).filter(Boolean)); if (!want.size) return {};
    const doc = new DOMParser().parseFromString(ppInertHtml(String(html || '').slice(0, 6e6)), 'text/html'), here = linkKey(base), site = FC.baseOf(hostOf(base));
    const full = u => { try { return new URL(String(u).trim(), base).href; } catch (e) { return ''; } }, is = u => u && want.has(picPath(full(u)));
    for (const m of doc.querySelectorAll('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"], link[rel="image_src"]')) if (is(m.getAttribute('content') || m.getAttribute('href'))) return { own: 1 };
    // The other story a link goes to, or '': not the page itself, a front page, a section, a picture file or another website.
    const story = a => { const u = full(a.getAttribute('href') || ''); if (!/^https?:/.test(u) || FC.baseOf(hostOf(u)) !== site) return ''; let p; try { p = new URL(u); } catch (e) { return ''; }
      const k = linkKey(u); return k === here || k.startsWith(here + '/') || /\.(jpe?g|png|webp|gif|avif)$/i.test(p.pathname) || p.pathname.replace(/\/+$/, '').length < 16 ? '' : u.replace(/#.*$/, ''); };
    let to = '', n = 0;
    for (const im of doc.querySelectorAll('img, source, video[poster]')) {
      const l = ['src', 'data-src', 'data-lazy-src', 'data-original', 'poster'].map(q => im.getAttribute(q)), ss = (im.getAttribute('srcset') || im.getAttribute('data-srcset') || '').split(/,\s+/).map(q => q.trim().split(/\s+/)[0]);
      if (![...l, ...ss].some(is)) continue;
      n++;
      const a = im.closest('a[href]'); let t = a ? story(a) : '';
      if (!a) for (let e = im.parentElement, i = 0; e && i < 5 && e !== doc.body && !/^(article|main)$/i.test(e.tagName) && !e.querySelector('h1'); e = e.parentElement, i++) { const s = new Set([...e.querySelectorAll('a[href]')].map(story).filter(Boolean)); if (s.size) { t = s.size === 1 ? [...s][0] : ''; break; } }
      if (!t) return { own: 1 };
      to = to || t;
    }
    return n ? { url: to } : {};
  }
  // The day in a page's address (/2007/05/10/), for pages that name no published date.
  const urlDay = u => { const m = /\/((?:19|20)\d\d)[/-](\d{1,2})[/-](\d{1,2})(?=[/_-])/.exec(u || ''), d = m && +m[2] <= 12 && +m[3] <= 31 ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : 0; return d && d < Date.now() + 2 * DAY ? d : 0; };
  // A page from before the video was posted cannot be the page that took it.
  function tooOld(x, clips) {
    if (!['same', 'maybe'].includes(x.kind) || (x.tk && ['embed', 'own', 'credit'].includes(x.tk))) return 0;
    const at = x.pub || urlDay(x.url), f = firstPub(x, clips); return at && f && f.at && at < f.at - 2 * DAY ? at : 0;
  }
  const showed = x => Object.values(x.pics || {}).filter(p => p.v === 'same' || p.v === 'maybe').map(p => p.img);
  // Looks up the right page of an answered result (nothing moves by itself there: x.real is offered).
  async function rightPage(id, k) {
    const x = (await results(id)).items[k]; if (!x || !x.pics) return {};
    let g = await pagePlain(x.url); if (!g.html) g = await pageInTab(x.url); if (!g.html) return { fail: 1 };
    const b = belongs(g.html, g.url || x.url, showed(x));
    await resChange(id, r => { const i = r.items[k]; if (!i) return; i.pg = 1; if (b.url) i.real = b.url; else delete i.real; if (!i.pub) { const d = PP_WATCH.articleDay(g.html) || urlDay(i.url); if (d) i.pub = d; } });
    return b;
  }
  // Puts a result on its right page, with its pictures and its answer. The new page is read after.
  async function movePage(c, k, url) {
    const nk = linkKey(url); let back = null;
    await resChange(c.id, r => {
      const x = r.items[k]; if (!x || nk === k) return;
      const had = r.items[nk]; back = { x: { ...x }, had: had && { ...had } };
      delete r.items[k]; r.seen[k] = [Date.now(), 'link']; delete r.seen[nk];
      const n = r.items[nk] = had || { k: nk, url, site: hostOf(url), title: '', pic: x.pic && showed(x).includes(x.pic) ? x.pic : '', kind: x.kind, tk: '', at: x.at, st: x.st, src: x.src || [], ...(x.ansAt ? { ansAt: x.ansAt } : {}), ...(x.fp ? { fp: x.fp } : {}) };
      n.pics = { ...x.pics, ...(n.pics || {}) }; n.via = x.url; n.need = 1; n.kind = mergeKind(n.tk == null ? n.kind : n.tk, n.pics);
      if (had && had.st === 'new' && x.st !== 'new') { n.st = x.st; n.ansAt = x.ansAt; }
    });
    if (!back) return null;
    stat('video.moved');
    await onePage(c, { url, title: '' }).catch(() => 0);
    return async () => { await resChange(c.id, r => { delete r.items[nk]; if (back.had) r.items[nk] = back.had; r.items[k] = { ...back.x, pg: 1 }; delete r.seen[k]; }); };
  }
  async function onePage(c, q, inTab) {
    const k = linkKey(q.url);
    stat('video.page');
    const g = inTab ? await pageInTab(q.url) : await pagePlain(q.url);
    if (g.gone) { await resChange(c.id, r => { r.seen[k] = [Date.now(), 'gone']; const it = r.items[k]; if (it && it.st === 'new' && (it.kind === 'unread' || it.pics)) delete r.items[k]; }); return 'gone'; }
    let o;
    if (!g.html) { stat('video.pageFail'); o = { kind: 'unread', fail: g.fail || 'open' }; } else o = await readPage(g.html, g.url || q.url, c, ytWho);
    const keep = KINDS.includes(o.kind);
    // The picture that found this page is only a link to another story: that story is the result.
    if (g.html && !['embed', 'own', 'credit'].includes(o.kind) && typeof DOMParser !== 'undefined') {
      const x = (await results(c.id)).items[k];
      if (x && x.pics && !x.via && x.st === 'new') { let b = {}; try { b = belongs(g.html, g.url || q.url, showed(x)); } catch (e) { console.warn('PageProof right page:', e); } if (b.url) { await movePage(c, k, b.url); return 'moved'; } }
    }
    await resChange(c.id, r => {
      const old = r.items[k];
      if (old && old.st !== 'new') { if (old.need && o.kind !== 'unread') { for (const f of ['title', 'pic', 'pub', 'quote', 'term', 'post', 'net', 'who', 'lp', 'lw']) if (o[f] && !old[f]) old[f] = o[f]; old.tk = o.kind; delete old.need; } return; }               // answered meanwhile
      const pics = old && old.pics;
      if (!keep && !pics) { r.seen[k] = [Date.now(), o.kind]; delete r.items[k]; return; }
      const it = r.items[k] = { ...(old || { at: Date.now(), st: 'new' }), k, url: q.url, site: hostOf(q.url), ...o, title: o.title || q.title || (old && old.title) || '', tk: o.kind };
      delete it.need; it.kind = mergeKind(o.kind, pics); it.pic = it.pic || (old && old.pic) || '';
      if (o.kind === 'unread') { it.tries = ((old && old.tries) || 0) + 1; it.triedAt = Date.now(); it.bad = 1; } else { delete it.tries; delete it.triedAt; delete it.fail; }
    });
    return o.kind;
  }
  async function pagePlain(url) {
    try {
      const r = await late(ppCalmFetch(url, 'text'), 40000);
      if (r.status === 404 || r.status === 410) return { gone: true };
      if (!r.ok) return { fail: r.status === 429 ? 'rest' : 'blocked' };
      if (!/html|xml|text\/plain/i.test(r.headers.get('content-type') || 'text/html')) return { fail: 'file' };
      const html = await late(r.text(), 20000);
      return html.length < 500 && !globalThis.PP_VIDEO_URL ? { fail: 'open' } : { html, url: r.url };
    } catch (e) { return { fail: 'open' }; }
  }
  // Runs INSIDE the tab. The page's own first code is wanted: once Instagram's script has run, the
  // block that names the account is replaced by a frame without the name.
  async function pageCodeInTab() {
    const t = (document.title + '\n' + (document.body ? document.body.innerText : '')).slice(0, 3000), short = (document.body ? document.body.innerText : '').length < 2500;
    if (document.querySelector('iframe[src*="challenges.cloudflare"], iframe[src*="captcha-delivery"], #px-captcha, #challenge-form, #challenge-running, form#captcha-form') || (short && /are you (a )?(robot|human)|not a robot|verify(ing)? (that )?you are (a )?human|just a moment|checking your browser|access (is )?(temporarily )?(denied|restricted)|pardon our interruption|unusual (traffic|activity)/i.test(t))) return { robot: true };
    if (/^\W*(404|410)\b|page (was )?not found|page (doesn['’]t|does not) exist/i.test(document.title)) return { gone: true };
    let first = '';
    try { const r = await fetch(location.href, { credentials: 'same-origin' }); if (r.ok) first = await r.text(); } catch (e) { /* what is on screen will do */ }
    return { html: (first.slice(0, 3e6) + '\n' + document.documentElement.outerHTML.slice(0, 3e6)), url: location.href };
  }
  async function pageInTab(url) {
    let tab = null;
    try {
      tab = await PP_SOCIAL.openQuiet(url, 25000, 'reading an article');
      await sleep(globalThis.PP_VIDEO_GAP != null ? 100 : 1500);
      const [x] = await late(api.scripting.executeScript({ target: { tabId: tab.id }, func: pageCodeInTab }), 30000);
      const o = (x && x.result) || {};
      if (o.robot) { if (globalThis.PP_PACE) await PP_PACE.rest(url, 'robot check'); return { fail: 'robot' }; }
      return o.gone ? { gone: true } : o.html ? o : { fail: 'open' };
    } catch (e) { return { fail: 'open' }; } finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
  }

  // ================================================================ by itself (the Keep searching tab, in your hours)
  const nextAt = c => { const e = EVERY[c.every] || 0; return e ? Math.max(c.last || 0, c.lastTry || 0, c.last || c.lastTry ? 0 : (c.everyAt || c.added || 0) - e) + e : 0; };
  let busy = false;
  // One thing at a time: a closed page's search, one that waited for a robot rest, a client whose turn
  // it is, then one page that would not open, tried once more in a quiet tab like you would open it.
  async function step() {
    if (busy || (RUN && !RUN.end) || await isLive()) return false;
    busy = true;
    try {
      if (await resume()) return true;
      const list = await clients(), now = Date.now();
      for (const c of list) {
        if (!c.pend || !c.pend.auto) continue;
        if (now - c.pend.at > CARRY_DAYS * DAY) { await edit(c.id, x => { if (x.pend) x.pend.auto = false; }); continue; }
        let wait = false; for (const e of new Set(c.pend.tasks.filter(t => t.s !== 'done').map(t => t.e))) if (await FC.textResting(e)) wait = true;
        if (!wait) return !!(await carryOn(c.id, 'auto'));
      }
      const due = list.filter(c => nextAt(c) && nextAt(c) <= now && !(c.pend && c.pend.auto)).sort((a, b) => nextAt(a) - nextAt(b))[0];
      if (due) { stat('video.auto'); return !!(await start(due.id, { by: 'auto' })); }
      // Pages found by a picture whose text was not read yet (the search page closed in between).
      for (const c of list) { const l = Object.values((await results(c.id)).items).filter(i => i.need && i.st === 'new' && now - i.at > 5 * 60000).slice(0, 3); if (l.length) { await Promise.all(l.map(x => onePage(c, x).catch(() => 0))); return true; } }
      // Results found by a picture before 2026-12-31: is the page really theirs? Three at a time, once each.
      for (const c of list) {
        const l = Object.values((await results(c.id)).items).filter(i => i.pics && !i.pg && !i.via && !i.need && ['new', 'stolen'].includes(i.st) && !PP_SOCIAL.isSocial(i.site) && !['embed', 'own', 'credit'].includes(i.tk)).slice(0, 3);
        if (l.length) { await Promise.all(l.map(async x => { const b = await rightPage(c.id, x.k).catch(() => ({ fail: 1 })); if (b.fail) await resChange(c.id, r => { if (r.items[x.k]) r.items[x.k].pg = 1; }); else if (b.url && x.st === 'new') await movePage(c, x.k, b.url); })); FC.touch('video'); return true; }
      }
      if (now - (step.tabAt || 0) > 2 * 60000 || globalThis.PP_VIDEO_GAP != null) {
        step.tabAt = now;
        for (const c of list) {
          const x = Object.values((await results(c.id)).items).find(i => (i.kind === 'unread' || (i.pics && i.tk === 'unread')) && i.st === 'new' && i.fail !== 'file' && i.fail !== 'robot' && (i.tries || 0) < UNREAD_TRIES && now - (i.triedAt || 0) > (globalThis.PP_VIDEO_GAP != null ? 0 : 3600000) && !(globalThis.PP_PACE && PP_PACE.resting(i.url)));
          if (x) { const how = await onePage(c, x, true); stat('video.tab'); if (how !== 'unread') { stat('video.tab.ok'); if (KINDS.includes(how)) stat('video.' + how); } FC.touch('video'); return true; }
        }
      }
      return false;
    } finally { busy = false; }
  }

  // ================================================================ does it work, and what would help?
  // "Check a page you found yourself": did PageProof have it, and if not, why not? The honest way to
  // see what the searches miss. The page goes with the results, like any other.
  async function checkPage(id, url) {
    const c = await client(id);
    if (!c || !/^https?:\/\//i.test(url)) return null;
    if (FC.cleanLink) url = FC.cleanLink({ url }).url;
    const k = linkKey(url), r0 = await results(id), it = r0.items[k], seen = r0.seen[k], site = hostOf(url);
    let why = '', kind = it ? it.kind : '';
    if (it && !it.hand) why = it.kind === 'unread' ? 'unread' : 'had';
    else if (it) return { why: (r0.hand || []).find(h => h.k === k)?.why || 'notlisted', kind, again: true };
    else {
      await listsReady(); await badReady([site]);
      const b = badKind(site);
      if (PP_SOCIAL.isSocial(site)) why = 'social';
      else if (isHid(site, url)) why = 'hidden';
      else if ((await approvals(c))(site, url)) why = 'ok';
      else if (RS_STOLEN.index().pages.has(FC.pageKey(url))) why = 'known';
      else if (b && (b.kind === 'adult' || b.kind === 'gamble')) why = 'adult';
      else if (FC.countryHides(site, await FC.shownCountries(), await FC.pursueSites())) why = 'country';
      if (why !== 'social') {
        kind = await onePage(c, { url, title: '' });
        if (kind === 'unread') kind = await onePage(c, { url, title: '' }, true);
      }
      if (!why) why = seen && seen[1] === 'words' || kind === 'words' ? 'words' : kind === 'none' || kind === 'gone' ? 'notnamed' : seen ? 'misread' : 'notlisted';
    }
    await resChange(id, r => {
      if (r.items[k] && !it) r.items[k].hand = 1;
      // A page that names nobody is still one of the client's: it is kept to answer.
      else if (!r.items[k] && ['notnamed', 'words', 'social', 'hidden', 'ok', 'known', 'adult', 'country'].includes(why)) { delete r.seen[k]; r.items[k] = { k, url, site, title: '', kind: 'name', at: Date.now(), st: 'new', hand: 1, quote: '' }; }
      r.hand = [...(r.hand || []).filter(h => h.k !== k), { k, at: Date.now(), why, kind }].slice(-300);
    });
    stat('video.hand'); stat('video.hand.' + why); FC.touch('video');
    return { why, kind };
  }
  const median = l => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b); return s[s.length >> 1]; };
  // Everything the Stats tab shows. days = how far back, id = one client or '' for all. Numbers only,
  // except the names, handles and websites under `terms` and `sites` (never in the stats file).
  async function numbers(days = 30, id = '') {
    const cut = Date.now() - days * DAY, O = { days, clients: 0, noHandles: 0, found: 0, by: { new: 0, stolen: 0, licensed: 0, removed: 0 }, kind: {}, group: {}, eng: {}, page2: { n: 0, stolen: 0 }, runs: { n: 0, ok: 0, robot: 0, odd: 0, stopped: 0, ms: [], read: 0, auto: 0 }, left: {}, unread: { n: 0, now: 0, saved: 0 }, hand: { n: 0 }, lag: [], terms: [], sites: [] };
    const T = {}, W = {}, ids = [], all = [];
    const row = () => ({ n: 0, only: 0, stolen: 0, licensed: 0, removed: 0, onlyStolen: 0 });
    for (const c of await clients()) {
      if (id && c.id !== id) continue;
      ids.push(c.id); O.clients++; if (!allHandles(c).length) O.noHandles++;
      const r = await results(c.id);
      for (const x of Object.values(r.items)) {
        if (x.at < cut || x.hand) continue;
        all.push(x); O.found++; O.by[x.st] = (O.by[x.st] || 0) + 1;
        const add = (o, only) => { o.n++; if (x.st !== 'new') o[x.st]++; if (only) { o.only++; if (x.st === 'stolen') o.onlyStolen++; } };
        add(O.kind[x.kind] || (O.kind[x.kind] = row()));
        const S = (x.src || []).map(s => s.split(':')), es = [...new Set(S.map(s => s[0]))], gs = [...new Set(S.map(s => s[1]))];
        for (const e of es) add(O.eng[e] || (O.eng[e] = row()), es.length === 1);
        for (const g of gs) add(O.group[g] || (O.group[g] = row()), gs.length === 1);
        if (S.length && S.every(s => +s[2] > 0)) { O.page2.n++; if (x.st === 'stolen') O.page2.stolen++; }
        if (x.bad) { O.unread.n++; if ((x.tk || x.kind) === 'unread') { O.unread.now++; const b = FC.baseOf(x.site); W[b] = (W[b] || 0) + 1; } else O.unread.saved++; }
        if (x.term && x.st !== 'new') { const t = T[x.term] || (T[x.term] = { term: x.term, id: c.id, ok: 0, no: 0 }); if (x.st === 'removed') t.no++; else t.ok++; }
        if (x.pub && x.at >= x.pub && x.at - x.pub < 400 * DAY) O.lag.push((x.at - x.pub) / DAY);
      }
      for (const q of r.runs) if (q.at >= cut) { const R = O.runs; R.read += q.read || 0; if (q.robot) R.robot++; if (q.odd) R.odd++; if (q.why === 'stopped') R.stopped++; if (q.next) continue; if (!q.carried) { R.n++; if (q.by === 'auto') R.auto++; } if (!q.why) { R.ok++; if (q.ms) R.ms.push(q.ms); } for (const [k, n] of Object.entries(q.left || {})) if (!q.carried) O.left[k] = (O.left[k] || 0) + n; }
      for (const h of r.hand || []) if (h.at >= cut) { O.hand.n++; O.hand[h.why] = (O.hand[h.why] || 0) + 1; }
    }
    O.runs.ok = Math.min(O.runs.ok, O.runs.n); O.runs.ms = median(O.runs.ms); O.lag = median(O.lag);
    O.terms = Object.values(T).sort((a, b) => (b.ok + b.no) - (a.ok + a.no)); O.sites = Object.entries(W).sort((a, b) => b[1] - a[1]).slice(0, 8);
    O.right = O.by.stolen + O.by.licensed; O.answered = O.right + O.by.removed;
    O.clips = typeof PP_CLIPS !== 'undefined' ? await PP_CLIPS.numbers(ids, cut, all) : null;
    O.shelf = typeof PP_SHELF !== 'undefined' ? await PP_SHELF.numbers(ids, cut) : {};
    O.help = helps(O);
    return O;
  }
  const GROUP = { names: 'Names in articles', handles: 'Handles', credit: 'Credit words', embed: 'Embedded posts', pics: 'Pictures of their videos' };
  // What the numbers point to: [key, what, why]. Only with enough behind it, never a guess.
  function helps(O) {
    const C = O.clips || { n: 0, by: {} }, K = O.kind, out = [], H = O.hand, pages = (n, w) => n + ' ' + (n === 1 ? 'page' : 'pages') + (w ? ' ' + w : '');
    if (H.notnamed) out.push(['pictures', C.n ? 'Adding more of their videos' : 'Searching with pictures of the videos', pages(H.notnamed) + ' you found yourself ' + (H.notnamed === 1 ? 'does' : 'do') + ' not name the client in a way PageProof can read. Only a picture of the video can find ' + (H.notnamed === 1 ? 'it' : 'those') + ', on the Their videos tab.']);
    if (H.notlisted) out.push(['wider', 'More names, a longer time, or the next pages of results', pages(H.notlisted) + ' you found yourself ' + (H.notlisted === 1 ? 'names' : 'name') + ' the client, but Google and Bing did not list ' + (H.notlisted === 1 ? 'it' : 'them') + ' in the searches that ran.']);
    if (H.misread) out.push(['reader', 'A fix in how PageProof reads pages', pages(H.misread) + ' you found yourself had been opened and wrongly left out. Save stats for Claude and send the file.']);
    if (O.unread.n >= 5 && O.runs.read && O.unread.now / Math.max(O.runs.read, O.unread.now) >= 0.15) out.push(['open', 'A better way into websites that refuse PageProof', pages(O.unread.now) + ' of ' + O.runs.read + ' read still would not open. The second try in a quiet tab opened ' + O.unread.saved + '.']);
    if (O.page2.stolen) out.push(['next', 'Reading more pages of results every time', pages(O.page2.stolen) + ' you marked Stolen ' + (O.page2.stolen === 1 ? 'was' : 'were') + ' only on the second page of results or later.']);
    if (O.runs.n >= 4 && O.runs.robot / O.runs.n >= 0.25) out.push(['robot', 'Fewer Google searches', 'A search site asked for a robot check in ' + O.runs.robot + ' of ' + O.runs.n + ' searches. Unticking a search that adds nothing helps.']);
    if (O.runs.n >= 4 && O.answered >= 10) for (const [g, o] of Object.entries(O.group)) if (g !== 'pics' && !o.onlyStolen && Object.keys(O.group).length > 1) out.push(['drop:' + g, 'Unticking "' + GROUP[g] + '"', 'No Stolen page was found only by this search, in ' + O.runs.n + ' searches. Without it a search takes about a minute less.']);
    for (const t of O.terms) if (t.no >= 5 && t.no / (t.no + t.ok) >= 0.7) out.push(['term', 'Words under "Leave out pages with" for ' + t.term, t.no + ' of its ' + (t.no + t.ok) + ' answered pages were wrong. The name may be shared with someone else.']);
    if (C.searched >= 5 && !C.used) out.push(['stills', 'Other stills, or the original videos', C.searched + ' videos were searched and no picture matched. Stills with something special in them work best, a person talking the least.']);
    const cv = (C.by || {}).cover, st = ['still', 'own'].map(k => (C.by || {})[k]).filter(Boolean);
    if (C.searched >= 10 && cv && cv.stolen && st.length && !st.some(o => o.onlyStolen)) out.push(['coveronly', 'Searching with the cover alone', 'In ' + C.searched + ' videos no Stolen page was found only by a still. Without stills a video takes about a third of the time.']);
    const wrong = (k, name) => { const o = K[k], a = o ? o.stolen + o.licensed + o.removed : 0; return a >= 10 && o.removed / a >= (k === 'same' ? 0.3 : 0.9) ? [o.removed, a, name] : null; };
    const w1 = wrong('same'), w2 = wrong('maybe');
    if (w1) out.push(['checker', 'A stricter picture check', w1[0] + ' of ' + w1[1] + ' answered "Same picture" pages were wrong. Save stats for Claude and send the file.']);
    if (w2) out.push(['maybe', 'Leaving out the Maybe pictures', w2[0] + ' of ' + w2[1] + ' answered Maybe pages were wrong.']);
    for (const [net, o] of Object.entries(O.shelf || {})) if (o.acc && o.bad === o.acc) out.push(['signin', 'Signing in to ' + NET_NAME[net] + ' in this browser', 'None of the ' + NET_NAME[net] + ' accounts could be read, so their new videos do not reach the shelf.']);
    const wait = Object.values(O.shelf || {}).reduce((a, o) => a + o.n - o.searched, 0), used = Object.values(O.shelf || {}).reduce((a, o) => a + o.used, 0);
    if (wait >= 10 && used) out.push(['shelf', 'Searching the videos waiting on the shelf', wait + ' new videos were not searched yet. ' + used + ' of the searched ones were used on another page.']);
    if (O.noHandles) out.push(['handles', 'Handles for ' + O.noHandles + (O.noHandles === 1 ? ' client' : ' clients'), 'Without them an embedded post cannot be recognised as theirs.']);
    return out;
  }
  // The same numbers for "Save stats for Claude": no client names, no handles, no websites.
  async function statLines(days = 30) {
    const O = await numbers(days), L = [], r = o => o.n + ' found (only this one ' + o.only + '), stolen ' + o.stolen + ' (only this one ' + o.onlyStolen + '), licensed ' + o.licensed + ', removed ' + o.removed;
    if (!O.clients) return [];
    L.push('  Clients ' + O.clients + ' (' + O.noHandles + ' without handles), pages found ' + O.found + ': stolen ' + O.by.stolen + ', licensed ' + O.by.licensed + ', removed ' + O.by.removed + ', waiting ' + O.by.new);
    L.push('  Searches ' + O.runs.n + ' (' + O.runs.auto + ' by itself), finished ' + O.runs.ok + ', robot check ' + O.runs.robot + ', results not readable ' + O.runs.odd + ', stopped ' + O.runs.stopped + ', usually ' + (O.runs.ms ? Math.round(O.runs.ms / 60000) + ' min' : 'not known') + ', pages read ' + O.runs.read);
    for (const [k, o] of Object.entries(O.kind)) L.push('  Kind ' + k + ': ' + r(o));
    for (const [k, o] of Object.entries(O.eng)) L.push('  Site ' + k + ': ' + r(o));
    for (const [k, o] of Object.entries(O.group)) L.push('  Search ' + k + ': ' + r(o));
    if (O.clips && O.clips.n) { L.push('  Videos ' + O.clips.n + ' (' + O.clips.files + ' dropped in), searched ' + O.clips.searched + ' with ' + O.clips.stills + ' pictures, used somewhere ' + O.clips.used); for (const [k, o] of Object.entries(O.clips.by)) L.push('  Pictures ' + k + ': ' + r(o)); }
    for (const [k, o] of Object.entries(O.shelf || {})) L.push('  Shelf ' + k + ': accounts ' + o.acc + ' (read ' + o.ok + ', failed ' + o.bad + '), new videos ' + o.n + ', searched ' + o.searched + ', used elsewhere ' + o.used);
    L.push('  Would not open ' + O.unread.n + ', opened later ' + O.unread.saved + '. Only on page 2 or later ' + O.page2.n + ', stolen ' + O.page2.stolen + '. Published to found ' + (O.lag == null ? 'not known' : Math.round(O.lag) + ' days'));
    L.push('  Left out: ' + (Object.entries(O.left).map(([k, n]) => k + ' ' + n).join(', ') || 'none'));
    try { const days0 = (await PP_STATS.all()).days, from = PP_STATS.dayKey(new Date(Date.now() - (days - 1) * DAY)), C = (PP_STATS.sum(Object.entries(days0).filter(([d]) => d >= from).map(([, v]) => v)) || {}).c || {}; const S = {}; for (const c of await clients()) for (const o of (await sift(c, (await results(c.id)).items)).values()) if (o.out) S[o.out] = (S[o.out] || 0) + 1; L.push('  Hidden from a result ' + (C['credit.hide'] || 0) + ', approved from a result ' + (C['credit.approve'] || 0) + '. Left out by the lists now: ' + (Object.entries(S).map(([k, n]) => k + ' ' + n).join(', ') || 'none')); } catch (e) { /* no stats */ }
    { let kn = 0, hd = 0, un = 0; for (const c of await clients()) { const V = typeof PP_CLIPS !== 'undefined' ? await PP_CLIPS.list(c.id).catch(() => []) : []; for (const x of Object.values((await results(c.id)).items)) { const f = x.st === 'removed' ? 0 : firstPub(x, V); if (f === 0) continue; if (!f) un++; else if (f.how === 'hand') hd++; else kn++; } } L.push('  First publication known ' + kn + ', put in by hand ' + hd + ', not known ' + un); }
    { let mv = 0, wr = 0, od = 0, rp = 0; for (const c of await clients()) { const V = typeof PP_CLIPS !== 'undefined' ? await PP_CLIPS.list(c.id).catch(() => []) : []; for (const x of Object.values((await results(c.id)).items)) { if (x.via) mv++; if (x.real) wr++; if (x.rep) rp++; if (x.st !== 'removed' && tooOld(x, V)) od++; } } L.push('  Right page: moved to the right story ' + mv + ', answered pages on the wrong story ' + wr + ', older than the video ' + od + '. Evidence reports made ' + rp); }
    L.push('  Pages found by hand and checked: ' + Object.entries(O.hand).map(([k, n]) => (k === 'n' ? 'all' : k) + ' ' + n).join(', '));
    if (typeof PP_WATCH !== 'undefined' && PP_WATCH.creditNumbers) { const P = await PP_WATCH.creditNumbers(days).catch(() => null); if (P) for (const [k, o] of Object.entries(P)) L.push('  Photo clients, ' + (k === 'hand' ? 'by hand (' + o.runs + ' searches)' : 'by itself') + ': pages read ' + o.pages + ', copies found ' + o.found + ', stolen ' + o.stolen + ', licensed ' + o.licensed + ', removed ' + o.removed); }
    try { const from = PP_STATS.dayKey(new Date(Date.now() - (days - 1) * DAY)), C = (PP_STATS.sum(Object.entries((await PP_STATS.all()).days).filter(([d]) => d >= from).map(([, v]) => v)) || {}).c || {}; L.push('  Credit search page: answers by key ' + (C['credit.key'] || 0) + ', same story answered together ' + (C['credit.group'] || 0) + ', clients searched one after another ' + (C['credit.queue'] || 0)); } catch (e) { /* no stats */ }
    L.push('  Would help: ' + (O.help.map(h => h[0]).join(', ') || 'nothing yet'));
    return L;
  }

  // Lines for the red and yellow notes on Home and Health (pp-selfcheck.js).
  async function alerts(D) {
    const out = [], o = (await api.storage.local.get('vidOdd').catch(() => ({}))).vidOdd || {}, n = k => (D && D.c && D.c[k]) || 0;
    if (typeof PP_SHELF !== 'undefined') out.push(...await PP_SHELF.alerts());
    for (const [k, name] of NETS) if ((o['clip.' + k] || 0) >= 3) out.push(['warn', 'Credit search can\'t read covers on ' + name, 'The last ' + o['clip.' + k] + ' ' + name + ' videos gave no picture. Check that this browser is signed in there. If it is, save stats for Claude and send the file.']);
    for (const e of ENGINES) if ((o[e] || 0) >= 3) out.push(['bad', 'Credit search can\'t read ' + (e === 'bing' ? 'Bing' : 'Google') + '\'s results', 'The last ' + o[e] + ' searches opened, but nothing on the page could be read. ' + (e === 'bing' ? 'Bing' : 'Google') + ' may have changed its page. Save stats for Claude and send the file.']);
    if (n('video.page') >= 30 && n('video.pageFail') / n('video.page') >= 0.7) out.push(['warn', 'Credit search could not open most articles', n('video.pageFail') + ' of ' + n('video.page') + ' pages in the last 7 days. Save stats for Claude and send the file.']);
    return out;
  }

  return { NETS, NET_NAME, ENGINES, KINDS, WHEN, WHEN0, inTime, firstPub, belongs, tooOld, urlDay, rightPage, movePage, acctOf, listPage, isTheirs, lookAcct, saveAcct, sift, visible, listsReady, approvals, shown, EVERY, clients, client, add, remove, edit, account, find, cleanExtra, ytChannel, at, allHandles, moreAccounts, plan, searchUrl, embedsIn, readPage, results, answer, countKinds, linkKey, hostOf, resChange, onePage, ytWho, mergeKind,
    start, carryOn, nextPages, resume, stop, live: () => RUN, isLive, runInfo, step, nextAt, alerts, tidy, checkPage, numbers, helps, statLines, GROUP };
})();
if (typeof module !== 'undefined') module.exports = PP_VIDEO;
