// Video search, part 3 (Ben's pick 9, 2026-12-30): a shelf of each video client's new videos.
//
// Every account on a client's card is looked at once a day (YouTube every 6 hours), one at a time,
// while Keep searching is on and in your hours. YouTube has a public feed. Instagram, TikTok, Facebook
// and X are read from ONE quiet page of the profile in this browser, at PageProof's usual slow pace and
// daily limits (PP_PACE). A site that asks for a robot check or a sign-in is left alone and said so.
// A new video goes on the shelf with its cover. Nothing is searched until you press Search.
// Kept: FC.meta 'vidLook:<client>' { acc: { 'ig|name': {...} }, seen: { 'ig:post': time } }. The videos
// themselves are PP_CLIPS videos with look = 1.
const PP_SHELF = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const DAY = 864e5, EVERY = { yt: 6 * 36e5 }, GAP = 2 * 60000, FIRST = 6, MOST_NEW = 24, WAIT_DAYS = 60, SEEN_DAYS = 400;
  const stat = (k, n = 1) => { try { PP_STATS.add(k, n); } catch (e) { /* no stats here */ } };
  const late = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('no answer')), ms))]);
  const locked = (name, opt, fn) => globalThis.navigator && navigator.locks ? navigator.locks.request(name, opt, fn) : fn(true);
  const load = async id => ({ acc: {}, seen: {}, ...((await FC.meta.get('vidLook:' + id)) || {}) });
  const change = (id, fn) => locked('pp-video-look', {}, async () => {
    const d = await load(id), out = await fn(d), cut = Date.now() - SEEN_DAYS * DAY;
    for (const [k, t] of Object.entries(d.seen)) if (t < cut) delete d.seen[k];
    await FC.meta.set('vidLook:' + id, d); return out;
  });
  const keyOf = a => a.net + '|' + a.h.toLowerCase();
  const on = c => c.shelf !== 'off';

  // The one page of each network that lists an account's videos.
  function pageOf(a) {
    if (globalThis.PP_SHELF_URL) return globalThis.PP_SHELF_URL(a);
    const h = encodeURIComponent(a.h);
    return { ig: 'https://www.instagram.com/' + h + '/', tt: 'https://www.tiktok.com/@' + h, x: 'https://x.com/' + h,     // the Media tab asks for a sign-in, the profile itself does not (2026-12-30)
      fb: /^(profile )?\d+$/.test(a.h) ? 'https://www.facebook.com/profile.php?id=' + a.h.replace(/\D/g, '') + '&sk=reels_tab' : 'https://www.facebook.com/' + h + '/reels/' }[a.net];
  }
  // Runs INSIDE the profile's quiet tab: the newest videos, newest first. [{ url, pic, title }]
  async function readAccountInTab(net, who) {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const RE = { ig: /\/(?:reel|reels|p|tv)\/[\w-]{5,}/, tt: /\/@[\w.\-]+\/video\/\d+/, fb: /\/(?:reel|videos)\/(?:[^/?#]+\/)?\d{6,}/, x: /\/\w+\/status\/\d+\/video\/\d+/ }[net];
    const robot = () => !!document.querySelector('iframe[src*="captcha"], [id*="captcha" i], [class*="captcha" i], form#challenge-form') || /confirm (that )?you('| a)re (a )?human|verify to continue|unusual (activity|traffic)|suspicious activity/i.test((document.body ? document.body.innerText : '').slice(0, 3000));
    const me = decodeURIComponent(location.pathname.split('/')[1] || '').toLowerCase();
    // X: a post with a player in it. Only the account's own posts, not what it reposted.
    const xPosts = () => [...document.querySelectorAll('article')].filter(a => !(a.parentElement && a.parentElement.closest('article')));
    const readX = () => {
      const out = new Map();
      for (const a of xPosts()) {
        const l = [...a.querySelectorAll('a[href*="/status/"]')].map(x => /^\/(\w+)\/status\/(\d+)/.exec(new URL(x.href).pathname)).find(Boolean);
        if (!l || l[1].toLowerCase() !== (who || me).toLowerCase()) continue;
        const v = a.querySelector('video'), TH = /(?:amplify_video|ext_tw_video|tweet_video)_thumb/;
        const im = [...a.querySelectorAll('img')].map(i => i.currentSrc || i.src).find(u => TH.test(u)) || [...a.querySelectorAll('[style*="_thumb"]')].map(e => (/url\(["']?(https?:[^"')]+)/.exec(e.style.backgroundImage || '') || [])[1]).find(u => TH.test(u || ''));
        if (!v && !im && !a.querySelector('[data-testid="videoPlayer"], [data-testid="videoComponent"]')) continue;
        const pic = (v && v.poster) || im || '', t = (a.querySelector('[data-testid="tweetText"], [lang]') || {}).innerText || '';
        out.set(l[2], { url: 'https://x.com/' + l[1] + '/status/' + l[2], pic: /^https?:/.test(pic) ? pic : '', title: t.replace(/\s+/g, ' ').trim().slice(0, 200), pin: /^\s*pinned/i.test(a.innerText || '') });
      }
      return [...out.values()];
    };
    const read = () => {
      if (net === 'x') return readX();
      const out = new Map();
      for (const a of document.querySelectorAll('a[href]')) {
        const h = a.href; if (!RE.test(h)) continue;
        // On an Instagram profile a photo post has the same kind of link: only the ones marked as a video.
        if (net === 'ig' && /\/p\//.test(h) && !a.querySelector('svg[aria-label*="Clip" i], svg[aria-label*="Reel" i], svg[aria-label*="Video" i]')) continue;
        const u = new URL(h); u.search = ''; u.hash = ''; const url = u.href;
        const im = [...a.querySelectorAll('img')].sort((x, y) => y.clientWidth * y.clientHeight - x.clientWidth * x.clientHeight)[0], bg = im ? null : [a, ...a.querySelectorAll('*')].map(e => /url\(["']?(https?:[^"')]+)/.exec(getComputedStyle(e).backgroundImage || '')).find(Boolean);
        const pic = im ? im.currentSrc || im.src : bg ? bg[1] : '';
        const title = ((im && im.alt) || a.getAttribute('aria-label') || a.title || '').trim().replace(/^reel tile preview$/i, '').slice(0, 200), had = out.get(url);
        if (!had) out.set(url, { url, pic: /^https?:/.test(pic) ? pic : '', title, pin: /pinned/i.test(a.innerText || '') || !!a.querySelector('svg[aria-label*="Pinned" i]') });
        else { if (!had.pic && /^https?:/.test(pic)) had.pic = pic; if (!had.title) had.title = title; }
      }
      return [...out.values()];
    };
    let l = [];
    for (let i = 0; i < 20; i++) { l = read(); if (l.filter(x => x.pic).length >= 6 || robot()) break; await wait(500); }
    if (l.length && !l.some(x => x.pic)) { window.scrollBy(0, innerHeight); await wait(1500); l = read(); }
    // X only draws the posts near the screen: a few steps down bring the ones before.
    if (net === 'x') { const all = new Map(l.map(x => [x.url, x])); for (let i = 0; i < 4 && l.length; i++) { window.scrollBy(0, innerHeight * 1.5); await wait(900); for (const x of read()) if (!all.has(x.url) || !all.get(x.url).pic) all.set(x.url, x); } l = [...all.values()]; }
    const t = (document.body ? document.body.innerText : '').slice(0, 4000);
    // Signed in: each site keeps a note of it that its own pages can read. Unknown for TikTok.
    const inn = { x: /(?:^|; )twid=/, fb: /(?:^|; )c_user=/, ig: /(?:^|; )ds_user_id=/ }[net], signed = inn ? inn.test(document.cookie) : null;
    const posts = net === 'x' ? xPosts().length : net === 'ig' ? document.querySelectorAll('a[href*="/p/"]').length : 0;
    const gone = !l.length && /this account doesn['’]t exist|account suspended|sorry, this page isn['’]t available|couldn['’]t find this account|this content isn['’]t available/i.test(t);
    const login = /\/login|onboarding|mode=login/.test(location.href), empty = !l.length && (posts > 0 || /no (posts|videos|reels|content) yet|hasn['’]t (posted|uploaded)|upload your first/i.test(t));
    return { items: l.slice(0, 24), robot: !l.length && robot(), signed, posts, gone, empty,
      wall: !l.length && !empty && !gone && (login || (!signed && /\b(log in|sign up|sign in)\b/i.test(t) && !/something went wrong/i.test(t))) };
  }
  async function youTube(a, had) {
    const get = async u => { if (globalThis.PP_PACE && !(await PP_PACE.turn(u, 60000))) return { err: 'rest' }; const r = await late(fetch(u, { credentials: 'omit' }), 25000); return r.ok ? { t: await r.text() } : { err: r.status === 404 ? 'gone' : 'open' }; };
    const base = globalThis.PP_SHELF_YT || 'https://www.youtube.com';
    let cid = a.cid || (/^UC[\w-]{22}$/.exec(a.h) || /\/channel\/(UC[\w-]{22})/.exec(a.url || '') || []).slice(-1)[0] || '', who = null;
    // youtube.com/user/abc and youtube.com/@abc can be two channels: the link on the card is followed as written.
    const path = /youtube\.com\/((?:c|user)\/[^/?#]+|[^/?#@]+$)/.exec(a.url || '');
    if (!cid && !path) cid = had || '';
    if (!cid) {
      who = await PP_VIDEO.ytChannel(path ? decodeURIComponent(path[1]) : '@' + a.h); if (who.err) return who;
      cid = who.cid;
    }
    const r = await get(base + '/feeds/videos.xml?channel_id=' + cid); if (r.err) return { ...r, cid, who };
    const d = new DOMParser().parseFromString(r.t, 'text/xml'), items = [];
    for (const e of d.getElementsByTagName('entry')) {
      const g = n => { const x = e.getElementsByTagName(n)[0]; return x ? x.textContent.trim() : ''; }, id = g('yt:videoId'), l = e.getElementsByTagName('link')[0];
      if (/^[\w-]{11}$/.test(id)) items.push({ url: l && /\/shorts\//.test(l.getAttribute('href') || '') ? 'https://www.youtube.com/shorts/' + id : 'https://www.youtube.com/watch?v=' + id, title: g('title').slice(0, 200), pub: Date.parse(g('published')) || 0, pic: '' });
    }
    return { cid, who, items, empty: !items.length && /<feed/.test(r.t) };
  }
  async function quiet(a) {
    let tab = null, r = null;
    try {
      tab = await PP_SOCIAL.openQuiet(pageOf(a), 30000, 'looking for new videos');
      const [x] = await late(api.scripting.executeScript({ target: { tabId: tab.id }, func: readAccountInTab, args: [a.net, /^(?:profile )?\d+$/.test(a.h) ? '' : a.h] }), 45000);
      r = x && x.result;
      // It opened, asked for nothing, and still showed no video PageProof could see: the page's layout is kept
      // in Documents › PageProof › problems, so the reader can be put right.
      if (r && !r.items.length && !r.empty && !r.robot && !r.wall && !r.gone && typeof PP_SELF !== 'undefined') await PP_SELF.saveProblem('videos-' + PP_SELF.siteKey(pageOf(a)), await PP_SELF.pageOf(tab.id, 'videos', pageOf(a)), { every: 6 * 36e5 }).catch(() => '');
    } catch (e) { if (e && e.paced) return { err: 'rest' }; return { err: 'open' }; } finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
    if (!r) return { err: 'open' };
    if (r.robot) { if (globalThis.PP_PACE) await PP_PACE.rest(pageOf(a), 'robot check'); return { err: 'robot' }; }
    if (!r.items.length && !r.empty) return { err: r.gone ? 'nobody' : r.wall ? 'wall' : 'read', signed: r.signed };
    return r;
  }
  // One look at one account. Gives back { n: new videos, err }.
  async function look(c, a) {
    const k = keyOf(a), d0 = await load(c.id), was = d0.acc[k] || {}, first = !was.okAt;
    const r = a.net === 'yt' ? await youTube(a, was.cid).catch(() => ({ err: 'open' })) : await quiet(a);
    if (r.err === 'rest') return { n: 0, err: 'rest' };                       // not a look: tried again when the site may be read
    stat('shelf.look.' + a.net); if (r.err) stat('shelf.fail.' + a.net);
    let n = 0;
    if (!r.err) {
      const have = new Set((await PP_CLIPS.list(c.id)).filter(v => v.post).map(v => v.net + ':' + v.post)), add = [];
      const l = r.items.map(x => ({ ...x, p: PP_CLIPS.postOf(x.url) })).filter(x => x.p && x.p.net === a.net && x.p.post);
      for (const x of l) { const pk = a.net + ':' + x.p.post; x.pk = pk; if (!d0.seen[pk] && !have.has(pk)) add.push(x); }
      // The first look only brings the newest few: the older ones are not news. A pinned post is old.
      const show = add.filter(x => !first || !x.pin).slice(0, first ? FIRST : MOST_NEW), dead = new Set();
      for (const x of show.slice().reverse()) {
        const v = await PP_CLIPS.fromShelf(c.id, { net: a.net, post: x.p.post, url: x.p.url, title: x.title || '', who: a.h, pub: x.pub || 0 }, x.pic).catch(() => null);
        if (v) n++; else dead.add(x.pk);                                      // its cover did not load: next time again
      }
      await change(c.id, d => { for (const x of l) if (!dead.has(x.pk)) d.seen[x.pk] = Date.now(); });
      if (n) stat('shelf.new.' + a.net, n);
    }
    await change(c.id, d => {
      const o = d.acc[k] || (d.acc[k] = {});
      o.at = Date.now(); o.looks = (o.looks || 0) + 1; if (r.cid) o.cid = r.cid;
      if (r.err) { o.err = r.err; o.signed = r.signed ? 1 : 0; o.fails = (o.fails || 0) + 1; } else { delete o.err; o.fails = 0; o.none = r.items.length ? 0 : 1; o.okAt = o.at; o.n = (o.n || 0) + n; if (n) o.newAt = o.at; }
    });
    // The channel is now known for sure: the card shows its name from here on.
    if (r.who) await PP_VIDEO.edit(c.id, x => { const o = (x.acc.yt || []).find(y => y.h === a.h); if (o) { o.cid = r.who.cid; if (r.who.name) o.name = r.who.name; if (r.who.h && r.who.h.toLowerCase() !== o.h.toLowerCase()) { o.h = r.who.h; o.url = 'https://www.youtube.com/@' + encodeURIComponent(r.who.h); } delete o.wait; } });
    FC.touch('video');
    return { n, err: r.err || '' };
  }
  const nextAt = (a, o) => !o || !o.at ? 0 : o.at + (EVERY[a.net] || DAY);
  const watched = c => PP_VIDEO.allHandles(c);
  // By itself (runner.js): one account whose turn it is, then nothing for 2 minutes.
  let lastAt = 0;
  async function step() {
    const quick = globalThis.PP_VIDEO_GAP != null;
    if (!quick && Date.now() - lastAt < GAP) return false;
    return locked('pp-video-shelf', { ifAvailable: true }, async got => {
      if (!got) return false;
      for (const c of await PP_VIDEO.clients()) {
        if (!on(c)) continue;
        await tidy(c.id);
        const d = await load(c.id), now = Date.now();
        for (const a of watched(c)) {
          if (nextAt(a, d.acc[keyOf(a)]) > now) continue;
          if (a.net !== 'yt' && globalThis.PP_PACE && PP_PACE.resting(pageOf(a))) continue;
          lastAt = now; const r = await look(c, a); lastAt = Date.now();
          if (r.err !== 'rest') return true;
        }
      }
      return false;
    });
  }
  // Look now: every account of one client, one after another. tick(i, of, account).
  async function lookNow(id, tick) {
    return locked('pp-video-shelf', { ifAvailable: true }, async got => {
      if (!got) return { busy: true };
      const c = await PP_VIDEO.client(id), l = c ? watched(c) : [], out = { n: 0, bad: 0, rest: 0, of: l.length };
      for (const [i, a] of l.entries()) { if (tick) tick(i + 1, l.length, a); const r = await look(c, a); out.n += r.n; if (r.err === 'rest') out.rest++; else if (r.err) out.bad++; }
      stat('shelf.now'); return out;
    });
  }
  // Videos nobody searched for 60 days leave the shelf.
  const TIDY = new Map();
  async function tidy(id) {
    if (Date.now() - (TIDY.get(id) || 0) < 6 * 36e5) return;
    TIDY.set(id, Date.now());
    for (const v of await PP_CLIPS.list(id)) if (v.look && !v.job && !v.did && v.at < Date.now() - WAIT_DAYS * DAY) await PP_CLIPS.remove(id, v.id);
  }
  async function removeAll(id) { const d = await FC.meta.get('vidLook:' + id); await FC.meta.del('vidLook:' + id); return async () => { if (d) await FC.meta.set('vidLook:' + id, d); }; }
  // The accounts of a client with their last look, for the page.
  async function accounts(c) { const d = await load(c.id); return watched(c).map(a => ({ ...a, ...(d.acc[keyOf(a)] || {}), next: nextAt(a, d.acc[keyOf(a)]) })); }

  // ---- does it work? Per network: accounts, how many could be read, new videos, searched, used.
  async function numbers(ids, cut) {
    const O = {}, row = n => O[n] || (O[n] = { acc: 0, ok: 0, bad: 0, n: 0, searched: 0, used: 0 });
    for (const id of ids) {
      const c = await PP_VIDEO.client(id); if (!c) continue;
      if (on(c)) for (const a of await accounts(c)) { const o = row(a.net); o.acc++; if (a.err) o.bad++; else if (a.okAt) o.ok++; }
      const hit = new Set(); for (const x of Object.values((await PP_VIDEO.results(id)).items)) if (x.st !== 'removed') for (const [k, p] of Object.entries(x.pics || {})) if (p.v === 'same') hit.add(k.split(':')[0]);
      for (const v of await PP_CLIPS.list(id)) if (v.look && v.at >= cut) { const o = row(v.net); o.n++; if (v.did) { o.searched++; if (hit.has(v.id)) o.used++; } }
    }
    return O;
  }
  // Early warning: every account of a network failed its last 2 looks or more.
  async function alerts() {
    const by = {}, out = [];
    for (const c of await PP_VIDEO.clients()) if (on(c)) for (const a of await accounts(c)) if (a.at) (by[a.net] || (by[a.net] = [])).push(a);
    for (const [net, l] of Object.entries(by)) if (l.every(a => a.err && a.fails >= 2)) {
      const name = PP_VIDEO.NET_NAME[net], wall = l.some(a => a.err === 'wall');
      out.push(['warn', 'New videos on ' + name + ' can\'t be read', 'None of the ' + (l.length === 1 ? 'accounts' : l.length + ' accounts') + ' there could be read the last 2 times. ' + (wall ? 'Sign in to ' + name + ' in this browser.' : name + ' may have changed its page. Save stats for Claude and send the file.')]);
    }
    return out;
  }
  return { look, step, lookNow, accounts, numbers, alerts, removeAll, on, pageOf, tidy };
})();
if (typeof module !== 'undefined') module.exports = PP_SHELF;
