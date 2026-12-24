// 4.43 Copies found helpers (mechanics review, the chosen picks from batch 2). Loaded after fc-store.js.
//  1. Rule suggestions from your answers: 3+ copies of one client marked Licensed on one site ->
//     "Approve it for this client?". Can be undone, put off for a week, or never asked again.
//     ("You removed N copies on this site. Hide this site?" was REMOVED 2026-12-23: Ben, "Stop
//     asking these". Don't re-add it. Hiding a site by hand is unchanged.)
//  2. Each client's own site: a site whose name carries the client's name -> "Is it their own
//     site?" (asked once). Yes = approved for that client, so its copies are Licensed by themselves.
//  4. Weak Maybes put themselves away: a Maybe under 50% nobody answered in 30 days moves to Removed
//     ("Weak Maybe, never answered"). Not on sites with a Stolen copy. Put back still works.
//  8. (The sweep of a Stolen site was REMOVED 2026-11-30: 30 days, 2,786 pictures, 0 copies found.
//     2026-11-30: don't re-add it.) readMap, pagePics and addFound stay for Credit search and
//     Watching.
const FC_RULES = (() => {
  const DAY = 864e5;
  const squash = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
  const siteName = base => squash(String(base || '').replace(/\.(co|com|org|net|gov|ac)?\.?[a-z]{2,}$/i, '').replace(/^www\./, ''));

  // ---------------------------------------------------------------- 1 + 2 rule suggestions
  async function asked() { return (await FC.meta.get('ruleAsked')) || {}; }
  async function setAsked(key, v) { const a = await asked(); a[key] = v; await FC.meta.set('ruleAsked', a); }
  // list: the copies a page has just read (All copies passes its own, so nothing is read twice).
  async function suggestions(now = Date.now(), list = null) {
    const all = list || await FC.allCopiesSoft();
    const clients = new Map((await FC.DB.all('clients')).map(c => [c.name, c]));
    const a = await asked();
    const open = k => !(a[k] === true || (typeof a[k] === 'number' && a[k] > now));
    const sites = new Map(), breathe = FC.breather(12, 'looking for sites to approve');
    for (const c of all) {
      await breathe();
      const base = FC.baseOf(c.site);
      let e = sites.get(base);
      if (!e) sites.set(base, e = { base, lic: {}, fresh: [], social: false });
      if (c.use === 'social' || (typeof RS_LISTS !== 'undefined' && RS_LISTS.wholeSocial && RS_LISTS.wholeSocial(base))) e.social = true;
      if (c.status === 'licensed' && !c.auto && c.client) e.lic[c.client] = (e.lic[c.client] || 0) + 1;
      else if (c.status === 'new') e.fresh.push(c);
    }
    const out = [];
    for (const e of sites.values()) {
      await breathe();
      if (e.social) continue;                 // a whole social site can't be approved
      for (const [cl, n] of Object.entries(e.lic)) {
        const c = clients.get(cl);
        if (n >= 3 && c && !(c.licensed || []).includes(e.base) && open('partner|' + cl + '|' + e.base)) out.push({ kind: 'partner', key: 'partner|' + cl + '|' + e.base, site: e.base, client: cl, n, fresh: e.fresh.filter(x => x.client === cl).length });
      }
      // The client's own site: its name is in the site's name ("Harbor Times" -> harbortimes.com).
      const sn = siteName(e.base);
      for (const cl of new Set(e.fresh.map(x => x.client).filter(Boolean))) {
        const c = clients.get(cl), nm = squash(cl);
        if (!c || nm.length < 5 || sn.length < 5 || (c.licensed || []).includes(e.base)) continue;
        if ((sn.includes(nm) || nm.includes(sn)) && open('own|' + cl + '|' + e.base)) out.push({ kind: 'own', key: 'own|' + cl + '|' + e.base, site: e.base, client: cl, n: e.fresh.filter(x => x.client === cl).length });
      }
    }
    const rank = { own: 0, partner: 1 };
    return out.sort((x, y) => rank[x.kind] - rank[y.kind] || y.n - x.n).slice(0, 3);
  }
  // Yes to a suggestion. Returns an undo.
  async function accept(s) {
    await setAsked(s.key, true);
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('rules.yes.' + s.kind);
    await FC.licenseSite(s.client, s.site, true);
    if (s.kind === 'own') { const o = (await FC.meta.get('ownSites')) || {}; o[s.client] = [...new Set([...(o[s.client] || []), s.site])]; await FC.meta.set('ownSites', o); }
    const ids = (await FC.allCopies()).filter(c => c.status === 'new' && c.client === s.client && FC.baseOf(c.site) === s.site).map(c => c.id);
    const undoAns = ids.length ? await FC.answer(ids, 'licensed', { auto: s.kind === 'own' ? 'The client\'s own site' : 'Approved site for this client' }) : null;
    return async () => {
      await FC.licenseSite(s.client, s.site, false);
      if (undoAns) await undoAns();
      if (s.kind === 'own') { const o = (await FC.meta.get('ownSites')) || {}; o[s.client] = (o[s.client] || []).filter(x => x !== s.site); await FC.meta.set('ownSites', o); }
      await setAsked(s.key, undefined);
    };
  }
  async function later(s) { await setAsked(s.key, Date.now() + 7 * DAY); if (typeof PP_STATS !== 'undefined') PP_STATS.add('rules.later.' + s.kind); }
  async function never(s) { await setAsked(s.key, true); if (typeof PP_STATS !== 'undefined') PP_STATS.add('rules.never.' + s.kind); }
  async function ownSites() { return (await FC.meta.get('ownSites')) || {}; }

  // ---------------------------------------------------------------- 4 weak Maybes
  const WEAK_PCT = 50, WEAK_DAYS = 30;
  function isWeak(c, stolenSites, now = Date.now()) {
    return c.status === 'new' && c.match === 'maybe' && c.pct != null && c.pct >= 0 && c.pct < WEAK_PCT && !c.skipped
      && now - Date.parse(c.firstSeen || now) > WEAK_DAYS * DAY && !c.known && !c.repeat && !c.backIn && !stolenSites.has(FC.baseOf(c.site));
  }
  async function tidyWeak(now = Date.now()) {
    const all = await FC.allCopies();
    const stolen = new Set(all.filter(c => c.status === 'stolen').map(c => FC.baseOf(c.site)));
    const ids = all.filter(c => isWeak(c, stolen, now)).map(c => c.id);
    if (!ids.length) return 0;
    await FC.answer(ids, 'removed', { removedBy: 'weakmaybe' });
    const was = (await FC.meta.get('weakNote')) || null;
    await FC.meta.set('weakNote', { at: new Date(now).toISOString(), n: ids.length + (was && !was.seen ? was.n : 0), seen: false });
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('rules.weakRemoved', ids.length);
    return ids.length;
  }
  async function weakNote() { return (await FC.meta.get('weakNote')) || null; }
  async function weakSeen() { const w = await weakNote(); if (w) await FC.meta.set('weakNote', { ...w, seen: true }); }

  // ---------------------------------------------------------------- 4.45 strong claims (Home)
  // A new copy that is the same photo (Same, or 80% or more lines up) on a site you marked Stolen
  // before (or a page on your stolen before list), a shop, or with the client's credit taken off.
  function isStrong(c, stolenBases) {
    if (c.status !== 'new') return false;
    const same = c.match === 'same' || (c.pct != null && c.pct >= 80);
    if (!same || c.credit === 'kept') return false;
    const rep = c.repeat > 0 || c.known || (stolenBases && stolenBases.has(FC.baseOf(c.site)));
    let use = c.use;
    try { use = FC.useOf(c); } catch (e) { /* the saved one */ }
    return !!(rep || use === 'shop' || c.credit === 'removed');
  }

  // ---------------------------------------------------------------- page readers (Credit search, Watching)
  // Reads one sitemap: more sitemaps, pages, and pictures (image sitemaps name them directly).
  function readMap(xml) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const tag = n => [...doc.getElementsByTagName('*')].filter(e => e.localName === n);
    const maps = tag('sitemap').map(s => [...s.children].find(e => e.localName === 'loc')).filter(Boolean).map(e => e.textContent.trim());
    const pics = [], pages = [];
    for (const u of tag('url')) {
      const loc = [...u.children].find(e => e.localName === 'loc');
      if (!loc) continue;
      const page = loc.textContent.trim();
      const imgs = [...u.getElementsByTagName('*')].filter(e => e.localName === 'loc' && e.parentElement && e.parentElement.localName === 'image').map(e => e.textContent.trim());
      if (imgs.length) for (const img of imgs) pics.push({ page, img }); else pages.push(page);
    }
    return { maps, pics, pages };
  }
  // The big pictures on one page (its share picture and the pictures in the story).
  function pagePics(html, page) {
    const out = new Set();
    const og = /<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)/gi;
    for (const m of html.matchAll(og)) out.add(m[1]);
    for (const m of html.matchAll(/<img[^>]+src=["']([^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi)) { if (out.size >= 6) break; out.add(m[1]); }
    return [...out].map(u => { try { return new URL(u.replace(/&amp;/g, '&'), page).href; } catch (e) { return ''; } }).filter(u => /^https?:/.test(u)).map(img => ({ page, img }));
  }
  // A picture Credit search or Watching matched: added to New for that photo (once per page).
  // extra: { by: 'how it was found', tag: { via: 'credit' } }
  async function addFound(photoId, page, img, base, dist, extra = {}) {
    const key = typeof RS_UTIL !== 'undefined' ? RS_UTIL.key(page) : page.replace(/^https?:\/\/(www\.)?/, '');
    const id = photoId + '|' + key;
    if (await FC.DB.get('copies', id)) return false;
    const pk = FC.pageKey(page);
    if ((await FC.copiesOf(photoId)).some(c => c.pk === pk)) return false;
    const p = await FC.DB.get('photos', photoId);
    if (!p) return false;
    const site = (() => { try { return new URL(page).hostname.replace(/^www\./, ''); } catch (e) { return base; } })();
    const now = new Date().toISOString();
    const n = { id, photo: photoId, client: p.client || '', url: page, key, pk, site, title: '', thumb: '', img, engines: [], exact: false, pct: Math.max(0, 100 - dist * 6), match: 'maybe',
      firstSeen: now, lastSeen: now, times: 1, by: extra.by || 'a check of ' + base, ...(extra.tag || {}), status: 'new', online: 'up' };
    n.country = FC.countryOf(site); n.use = FC.useOf(n);
    await FC.DB.put('copies', n);
    p.copies = (await FC.copiesOf(photoId)).filter(c => c.status !== 'removed').length;
    await FC.DB.put('photos', p);
    FC.touch('copies'); FC.backupCopiesSoon();
    return true;
  }

  return { isStrong, suggestions, accept, later, never, ownSites, isWeak, tidyWeak, weakNote, weakSeen, readMap, pagePics, addFound, siteName, WEAK_PCT, WEAK_DAYS };
})();
