// Firm checks for one copy:
//  - the "Document or don't" rules, by kind of site (general rules only: nothing here names a
//    company, a client or a person, because this code is public),
//  - reading their page (without your cookies) for the credit line under the picture, signs they
//    sell something or show ads, and YouTube or social embeds,
//  - the date the photo was first published (from the firm's file names: 6.26.21_Subject_Lastname.jpg),
//  - a damages hint (statutory or actual) and the "Ready for legal?" list.
// Nothing from their page ever runs: it is read as text with DOMParser.
const PP_CHECKS = (() => {
  const DAY = 864e5;
  // ---------------------------------------------------------------- kinds of site and the rules
  const KINDS = [
    ['company', 'Company'], ['nonprofit', 'Non-profit'], ['university', 'Public university'], ['gov', 'Government agency'],
    ['church', 'Church or synagogue'], ['person', 'Individual (not famous)'], ['celeb', 'Celebrity or very popular person'],
    ['lawfirm', 'Law firm'], ['ugc', 'User-posted article'],
  ];
  const KIND_NAME = Object.fromEntries(KINDS);
  const KIND_RULES = {
    nonprofit: ['warn', 'Only document big non-profits that use the photo to sell something.'],
    university: ['stop', 'Don\'t document public universities unless the use is commercial, like selling tickets to a game or concert.'],
    gov: ['warn', 'Most government sites are not documented. A few agencies are, so check before you go on.'],
    church: ['stop', 'Don\'t document churches or synagogues.'],
    person: ['stop', 'Don\'t document individuals who are not celebrities.'],
    celeb: ['warn', 'Find the person\'s own address, not their company\'s (the company usually doesn\'t run their social media). Don\'t use IMDb: it lists their management.'],
    lawfirm: ['warn', 'If the attorney or firm is connected to the original article about the case, don\'t document it.'],
    ugc: ['stop', 'Don\'t document user-posted articles, unless the writer is staff or the site\'s terms say an editor reviews every post.'],
  };
  const UGC = /(^|\.)(medium\.com|blogspot\.[a-z.]+|wordpress\.com|tumblr\.com|reddit\.com|quora\.com|hubpages\.com|wattpad\.com|weebly\.com|livejournal\.com|substack\.com|tistory\.com|over-blog\.com)$/;
  const SOCIAL = /(^|\.)(facebook|instagram|twitter|x|threads|tiktok|pinterest|linkedin|youtube|snapchat)\.com$/;
  // A first guess at the kind of site. Only a guess: the person picks.
  function guessKind(c, pf, facts) {
    const site = String(c.site || '');
    const words = [pf && pf.siteName, pf && pf.title, facts && facts.names && facts.names[0], site].filter(Boolean).join(' ');
    if (/\.(gov|mil)(\.[a-z]{2})?$/.test(site) || /\bgov\.[a-z]{2}$/.test(site)) return 'gov';
    if (/\.edu(\.[a-z]{2})?$/.test(site) || /\b(university|college)\b/i.test(words)) return 'university';
    if (/\b(church|parish|synagogue|temple|ministr(y|ies)|diocese|congregation|chapel|mosque)\b/i.test(words)) return 'church';
    if (/\b(law ?firm|attorneys?|lawyers?|llp|esq|legal group|law group|law offices?)\b/i.test(words)) return 'lawfirm';
    if (UGC.test(site)) return 'ugc';
    if (SOCIAL.test(site)) return '';
    if (/\.org(\.[a-z]{2})?$/.test(site) || /\b(foundation|non-?profit|charity|association|society)\b/i.test(words)) return 'nonprofit';
    return 'company';
  }
  const NINTH = 'California, Oregon, Washington, Arizona, Nevada, Idaho, Montana, Alaska or Hawaii';
  // The rules that apply to this copy, worst first. kind = the saved kind of site ('' = not picked).
  function rules(c, kind, pf) {
    const out = [];
    if (kind && KIND_RULES[kind]) out.push({ lvl: KIND_RULES[kind][0], text: KIND_RULES[kind][1], why: KIND_NAME[kind] });
    if (pf && pf.ok && pf.yt && !pf.imgFound) out.push({ lvl: 'stop', text: 'The photo looks like it is inside a YouTube embed on their page. YouTube embeds are not accepted.', why: 'YouTube embed' });
    const embed = c.use === 'embedded' || (pf && pf.ok && pf.embedPost && !pf.imgFound);
    if (embed) {
      if (c.country && c.country !== 'United States') out.push({ lvl: 'stop', text: 'This is an embed on a site outside the U.S. (' + c.country + '). Embeds are not accepted outside the U.S.', why: 'Embed' });
      else out.push({ lvl: 'warn', text: 'This is an embed (their page shows the photo from another site). Embeds are not accepted in the 9th Circuit (' + NINTH + ') or outside the U.S. Don\'t mix embedded and copied uses in one case.', why: 'Embed' });
    }
    if (c.use === 'social') out.push({ lvl: 'info', text: 'Don\'t take screenshots of social media shares. If this is a share of the client\'s own post, remove it.', why: 'Social post' });
    if (pf && pf.agency) out.push({ lvl: 'info', text: 'The credit line names an agency (' + pf.agency + '). Only treat that as proper credit for agency clients.', why: 'Credit line' });
    const order = { stop: 0, warn: 1, info: 2 };
    return out.sort((a, b) => order[a.lvl] - order[b.lvl]);
  }
  const LVL = { stop: ['Stop', 'bad'], warn: ['Warn', 'warn'], info: ['Info', 'grey'] };

  // ---------------------------------------------------------------- reading their page
  const AGENCY = /\b(getty images|getty|associated press|ap photo|reuters|afp|shutterstock|alamy|splash news|splash|mega agency|backgrid|imagn|zuma press|zuma|wireimage|filmmagic|bauer-griffin|epa|sipa|bloomberg|polaris|rex features)\b/i;
  const ADS = [
    [/googlesyndication|adsbygoogle|doubleclick|googletagservices|adservice\.google/, 'Google ads'], [/amazon-adsystem/, 'Amazon ads'], [/taboola/, 'Taboola'],
    [/outbrain/, 'Outbrain'], [/mediavine/, 'Mediavine'], [/adthrive|raptive/, 'Raptive'], [/ezoic/, 'Ezoic'], [/criteo/, 'Criteo'], [/pubmatic/, 'PubMatic'],
    [/rubiconproject|magnite/, 'Magnite'], [/adnxs/, 'Xandr'], [/revcontent/, 'Revcontent'], [/mgid\.com/, 'MGID'], [/sharethrough/, 'Sharethrough'], [/media\.net/, 'Media.net'],
  ];
  const CREDIT = /(?:^|\b)(photo|photograph|image|picture|credit|courtesy|copyright)\b\s*(?:by|:|\/|-|–)?\s*\S|©|\(c\)\s*\S/i;
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
  // The file name part of a picture address, without size endings like -1024x768 or @2x.
  const fileKey = u => {
    let s = ''; try { s = new URL(u).pathname; } catch (e) { s = String(u || '').split('?')[0]; }
    // 2026-12-02: decoded first, so wp-content%2Fuploads%2F...%2Fphoto.jpg gives photo, and
    // WordPress's edited-copy ending (photo-e1759519725465.jpg) is dropped too.
    try { s = decodeURIComponent(s); } catch (e) { /* odd escapes */ }
    s = (s.split('/').pop() || '').toLowerCase().replace(/\.(jpe?g|png|webp|gif|avif)$/, '').replace(/[-_](\d{2,4}x\d{2,4}|scaled|large|medium|small|thumb|e\d{9,})$/g, '').replace(/@\dx$/, '');
    return s.length >= 5 ? s : '';
  };
  function findImg(doc, want) {
    if (!want) return null;
    for (const el of doc.querySelectorAll('img, source')) {
      const all = [el.getAttribute('src'), el.getAttribute('srcset'), el.getAttribute('data-src'), el.getAttribute('data-srcset'), el.getAttribute('data-lazy-src'), el.getAttribute('data-original')].filter(Boolean).join(' ').toLowerCase();
      if (all.includes(want)) return el.tagName === 'SOURCE' ? (el.closest('picture') && el.closest('picture').querySelector('img')) || el : el;
    }
    return null;
  }
  // The credit or caption line next to the picture: its <figcaption>, or a nearby element called
  // caption / credit, or a line that starts "Photo:" / "Credit:" / "©" close to it.
  function creditNear(el) {
    if (!el) return '';
    const fig = el.closest('figure');
    const cands = [];
    if (fig) cands.push(...fig.querySelectorAll('figcaption, [class*="credit" i], [class*="caption" i]'));
    let up = el.parentElement;
    for (let i = 0; up && i < 4; i++, up = up.parentElement) cands.push(...up.querySelectorAll('[class*="credit" i], [class*="caption" i], [class*="byline" i], small, cite'));
    let best = '';
    for (const c of cands) {
      const t = clean(c.textContent);
      if (!t || t.length > 300) continue;
      if (CREDIT.test(t)) return t.slice(0, 200);
      if (!best && /figcaption/i.test(c.tagName)) best = t.slice(0, 200);
    }
    return best;
  }
  async function readPage(c) {
    const at = new Date().toISOString();
    if (!/^https?:/i.test(c.url || '')) return { at, ok: false, why: 'No web address' };
    let html = '', final = c.url;
    try {
      // 4.64 : Instagram pages at most one every 30 seconds, none while a site rests after a 429.
      if (globalThis.PP_PACE && !(await PP_PACE.turn(c.url))) return { at, ok: false, paced: true, why: PP_PACE.nameOf(PP_PACE.siteOf(c.url)) + ' asked PageProof to slow down. It is read again later.' };
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(c.url, { credentials: 'omit', redirect: 'follow', signal: ctl.signal });
      clearTimeout(t);
      if (globalThis.PP_PACE) PP_PACE.note(r.url || c.url, r);
      if (!r.ok) {
        // 2026-12-16: a 403 / 503 that is only a "Checking your browser" screen (wall: see wallPage).
        let wall = false;
        if ((r.status === 403 || r.status === 503) && /html/i.test(r.headers.get('content-type') || '')) { try { wall = wallPage(new DOMParser().parseFromString(ppInertHtml((await r.text()).slice(0, 2e5)), 'text/html')); } catch (e) { /* unreadable */ } }
        return { at, ok: false, status: r.status, wall, why: r.status === 999 ? 'LinkedIn only shows this page to a signed-in browser' : 'The page answered ' + r.status, paced: r.status === 429 };
      }
      if (!/html/i.test(r.headers.get('content-type') || 'html')) return { at, ok: false, why: 'Not a web page' };
      html = (await r.text()).slice(0, 3e6); final = r.url || c.url;
    } catch (e) { return { at, ok: false, why: 'The page did not answer' }; }
    const doc = new DOMParser().parseFromString(ppInertHtml(html), 'text/html');
    const meta = n => { const m = doc.querySelector(`meta[property="${n}"], meta[name="${n}"]`); return m ? clean(m.getAttribute('content')) : ''; };
    const want = fileKey(c.img);
    const el = findImg(doc, want);
    const og = meta('og:image');
    const imgFound = !!el || (!!want && og.toLowerCase().includes(want));
    let credit = creditNear(el);
    // Selling: the page's own product data, a price tag, or an "Add to cart" button.
    let product = /product/i.test(meta('og:type')) || !!doc.querySelector('[itemtype*="schema.org/Product" i], [itemprop="price"], meta[property^="product:price"]');
    let price = meta('product:price:amount') ? (meta('product:price:currency') === 'USD' || !meta('product:price:currency') ? '$' : meta('product:price:currency') + ' ') + meta('product:price:amount') : '';
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const walk = o => {
          if (!o || typeof o !== 'object') return;
          if (Array.isArray(o)) return o.forEach(walk);
          const ty = [].concat(o['@type'] || []).join(' ');
          if (/\bProduct\b/.test(ty)) product = true;
          if (/\bOffer\b/.test(ty) && o.price != null && !price) price = (o.priceCurrency === 'USD' || !o.priceCurrency ? '$' : o.priceCurrency + ' ') + o.price;
          if (/(ImageObject|Photograph)/.test(ty) && !credit) { const cr = o.creditText || o.copyrightNotice || (o.author && (o.author.name || o.author)); if (typeof cr === 'string' && want && String(o.url || o.contentUrl || '').toLowerCase().includes(want)) credit = clean(cr).slice(0, 200); }
          for (const k of ['offers', '@graph', 'mainEntity', 'image']) if (o[k]) walk(o[k]);
        };
        walk(JSON.parse(s.textContent));
      } catch (e) { /* not readable */ }
    }
    if (!price) { const p = doc.querySelector('[itemprop="price"]'); if (p) price = clean(p.getAttribute('content') || p.textContent).slice(0, 20); }
    const cart = [...doc.querySelectorAll('button, a, input[type="submit"]')].some(b => /\b(add to (cart|bag|basket)|buy (it )?now|order now|shop now)\b/i.test(b.textContent || b.getAttribute('value') || ''));
    // Ads: ad networks named in the page's scripts and frames.
    const srcs = [...doc.querySelectorAll('script[src], iframe[src]')].map(x => x.getAttribute('src')).join(' ') + ' ' + (/adsbygoogle/.test(html) ? 'adsbygoogle' : '');
    const ads = ADS.filter(([re]) => re.test(srcs)).map(([, n]) => n);
    const yt = !!doc.querySelector('iframe[src*="youtube.com/embed" i], iframe[src*="youtube-nocookie.com/embed" i], iframe[data-src*="youtube.com/embed" i], lite-youtube');
    const embedPost = !!doc.querySelector('blockquote.instagram-media, blockquote.twitter-tweet, blockquote.tiktok-embed, iframe[src*="instagram.com/p/" i], iframe[src*="facebook.com/plugins" i], iframe[src*="platform.twitter.com" i]');
    const am = AGENCY.exec(credit || '');
    // 4.9: who posted it (for social posts), and whose posts a website shows embedded.
    const soc = socTags(doc, html, final);
    const embeds = embedAccounts(doc);
    return {
      soc, embeds, gone: softGone(doc), pics: ownPics(doc, final), wall: wallPage(doc), adult: adultSigns(doc, html),
      at, ok: true, url: final, imgFound, credit, agency: am ? am[1].replace(/\b\w/g, x => x.toUpperCase()) : '',
      sells: { product, cart, price: price ? String(price).slice(0, 24) : '' }, ads, yt, embedPost,
      // 4.30: the page's own main picture (a post's photo or video cover), so a social match
      // can be checked against what the post really shows.
      type: meta('og:type'),
      pic: (() => { const v = meta('og:image') || meta('twitter:image'); try { return v ? new URL(v, final).href : ''; } catch (e) { return ''; } })(),
      // 4.35: the post only shares another site's article (a link preview card), and which site.
      card: linkCard(doc, html, final, meta('og:image') || meta('twitter:image')),
      siteName: meta('og:site_name'), title: clean(meta('og:title') || (doc.querySelector('title') || {}).textContent || '').slice(0, 160),
    };
  }
  // 2026-12-02 (Ben: pages that are a 404): a "Page not found" page that still answers OK (a
  // site theme's own 404 page). The same test is in revsearch.js (softGone).
  const GONE_TEXT = /(^|[^a-z0-9])(404|page not found|page (does not|doesn't|no longer) exists?|page (is )?no longer available|nothing (was )?found|error 404)([^a-z0-9]|$)/i;
  function softGone(doc) {
    const t = clean((doc.querySelector('title') || {}).textContent), h = clean((doc.querySelector('h1') || {}).textContent);
    if (t && t.length < 120 && GONE_TEXT.test(t)) return true;
    return !!h && h.length < 80 && GONE_TEXT.test(h) && !doc.querySelector('article p + p');
  }
  // 2026-12-16 (Ben: kanotie.com, an adult site, showed as a copy): some sites only show a fake
  // "Checking your browser…" screen until the page's own code runs in a real browser, so a read
  // gets no pictures and no words. True for such a screen: its title or heading says so, and the
  // page has almost no text and none of its own pictures.
  const WALL_TEXT = /(checking (your|the|if the site connection is secure|you are human)|just a moment|verify(ing)? (that )?(you are|you're) (a )?human|are you (a )?(human|robot)|security check|ddos protection|attention required|please (wait|enable (javascript|js)|turn on javascript)|javascript is (required|disabled)|enable javascript (and cookies )?to (continue|view)|one moment,? please|human verification)/i;
  function wallPage(doc) {
    if (!doc || !doc.body) return false;
    const box = doc.body.cloneNode(true);
    for (const x of box.querySelectorAll('script, style, noscript, template, svg')) x.remove();
    const text = clean(box.textContent), t = clean((doc.querySelector('title') || {}).textContent);
    const head = clean([...doc.querySelectorAll('h1, h2')].map(h => h.textContent).join(' ')).slice(0, 300);
    if (text.length > 600 || ownPics(doc, 'https://x.invalid/').length) return false;
    return WALL_TEXT.test(t) || WALL_TEXT.test(head) || (text.length < 200 && WALL_TEXT.test(text));
  }
  // 2026-12-16 (Ben's pick 2): signs on their page that it is an adult (porn) site. Returns the
  // reasons found ([] when none). One strong sign is enough: the adult-site label many porn sites
  // carry (RTA), a page rating of "adult", an "Are you 18?" check, or the site's own name being
  // adult. Adult words in the title and description need two different ones, so a news story
  // with one such word in its headline stays clear.
  const ADULT_HARD = /(^|[^a-z])(porn\w*|xxx|hentai|nsfw|sex ?(cams?|videos?|chat|tube)|onlyfans leaks?|leaked nudes?|nudes?|naked|camgirls?|escorts?|milfs?|erotic\w*|adult (videos?|movies?|content|site)|fetish|hardcore|nude ?(pics|photos|videos?))(?=[^a-z]|$)/gi;
  const AGE_BTN = /^(yes,? )?(i am|i'm) (over |at least )?(18|21)( years old| or older| \+)?|^enter( site)?,? (i am|i'm) (over )?18|^(i am|i'm) an adult|^yes,? i am 18|^enter \(18\+\)/i;
  const AGE_HEAD = /(are you (over |at least )?(18|21)|you must be (18|21)|adults? only|18\+ only|age verification required|verify your age to (enter|continue)|this (website|site) contains (adult|sexually explicit))/i;
  function adultSigns(doc, html) {
    const out = [];
    if (!doc) return out;
    if (/RTA-5042-1996-1400-1577-RTA/i.test(html || '')) out.push('the adult-site label (RTA) porn sites carry');
    const rating = clean((doc.querySelector('meta[name="rating" i], meta[http-equiv="rating" i]') || { getAttribute: () => '' }).getAttribute('content'));
    if (/^(adult|mature|rta|restricted)/i.test(rating)) out.push('the page rates itself "' + rating.slice(0, 20) + '"');
    const btns = [...doc.querySelectorAll('button, a, input[type="submit"], input[type="button"]')].map(b => clean(b.textContent || b.getAttribute('value'))).filter(x => x && x.length < 60);
    const heads = [...doc.querySelectorAll('h1, h2, h3, label, [class*="age" i] p, [id*="age" i] p, dialog p')].map(h => clean(h.textContent)).filter(x => x && x.length < 160);
    if (btns.some(b => AGE_BTN.test(b)) || heads.some(h => AGE_HEAD.test(h))) out.push('an "Are you 18?" check');
    const meta = n => clean((doc.querySelector(`meta[property="${n}"], meta[name="${n}"]`) || { getAttribute: () => '' }).getAttribute('content'));
    const site = meta('og:site_name') || meta('application-name');
    if (site && (site.match(ADULT_HARD) || []).length) out.push('the site calls itself "' + site.slice(0, 40) + '"');
    const words = new Set(((clean((doc.querySelector('title') || {}).textContent) + ' ' + meta('description') + ' ' + meta('keywords')).match(ADULT_HARD) || []).map(w => w.toLowerCase().replace(/^[^a-z]+/, '').replace(/s$/, '')));
    if (words.size >= 2) out.push('adult words in its title or description (' + [...words].slice(0, 3).join(', ') + ')');
    return out;
  }
  // The page's own big pictures (in the article, not menus, side boxes or comments), at most 6.
  // 2026-12-15 (Ben's problem page from an art shop): many sites built with ASP.NET put the WHOLE page
  // inside one <form>, so "pictures in a form are not the page's own" threw out every picture.
  // Only a small form (a sign-up or search box, without the page's heading) is left out now.
  const smallForm = im => { const f = im.closest('form'); return !!f && !f.querySelector('h1, main, article, [role="main"]'); };
  const NOT_OWN = 'aside, nav, footer, [class*="related" i], [class*="sidebar" i], [class*="widget" i], [class*="comment" i], [class*="recommend" i], [class*="trending" i], [class*="popular" i], [class*="advert" i], [class*="promo" i]';
  function ownPics(doc, base) {
    const out = [], add = u => { try { const h = new URL(String(u || '').trim().split(/\s+/)[0], base).href; if (/^https?:/i.test(h) && !/(\.svg|\.gif|logo|icon|avatar|sprite|placeholder|pixel|gravatar|emoji)/i.test(h) && !out.includes(h)) out.push(h); } catch (e) { /* not an address */ } };
    const main = doc.querySelector('article, main, [role="main"], .entry-content, .post-content') || doc.body;
    for (const im of main ? main.querySelectorAll('img') : []) {
      if (out.length >= 6) break;
      if (im.closest(NOT_OWN) || smallForm(im)) continue;
      const w = parseInt(im.getAttribute('width'), 10), h = parseInt(im.getAttribute('height'), 10);
      if ((w && w < 150) || (h && h < 150)) continue;
      add(im.getAttribute('data-src') || im.getAttribute('data-lazy-src') || im.getAttribute('data-original') || im.getAttribute('src'));
    }
    return out;
  }
  // 4.35 : a social post that shares an article shows a link preview card (the article's
  // title, picture and site). Its picture is the article's, not one the account posted. Returns
  // { site, pic, only } or null: only = the post has no picture of its own besides the card.
  function linkCard(doc, html, url, ogPic) {
    let host = ''; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return null; }
    if (!/(^|\.)(linkedin\.com|x\.com|twitter\.com|facebook\.com|threads\.net|threads\.com|bsky\.app)$/.test(host)) return null;
    const isCard = typeof PP_SOCIAL !== 'undefined' && PP_SOCIAL.cardPic ? PP_SOCIAL.cardPic : () => '';
    const own = /feedshare-|\/media\/[A-Za-z0-9_-]+\.(?:jpg|png)|pbs\.twimg\.com\/media\//i;
    let site = '';
    // LinkedIn's public post page: the shared article's link goes through linkedin.com/redir/redirect?url=… or lnkd.in.
    const a = [...doc.querySelectorAll('a[href]')].find(x => /article|card|share-link|external/i.test((x.getAttribute('data-tracking-control-name') || '') + ' ' + (x.className || '')) && /redir\/redirect|lnkd\.in|l\.facebook\.com|t\.co\//.test(x.getAttribute('href') || ''));
    if (a) { try { const u = new URL(a.getAttribute('href'), url); site = (u.searchParams.get('url') || u.searchParams.get('u') || ''); site = site ? new URL(site).hostname.replace(/^www\./, '') : ''; } catch (e) { /* no site */ } }
    const cardImg = isCard(ogPic) ? ogPic : (String(html).match(/https:\/\/media\.licdn\.com\/dms\/image\/[^"'\s<>]*articleshare-[^"'\s<>]*/i) || String(html).match(/https:\/\/pbs\.twimg\.com\/card_img\/[^"'\s<>]*/i) || [''])[0].replace(/&amp;/g, '&');
    if (!cardImg && !a) return null;
    if (!site) { const t = doc.querySelector('meta[property="og:description"]'); const m = /\b([a-z0-9-]+\.(?:com|net|org|co\.uk|news))\b/i.exec((t && t.getAttribute('content')) || ''); if (m && !/linkedin|lnkd|twitter|facebook/i.test(m[1])) site = m[1].toLowerCase(); }
    return { site, pic: cardImg, only: !!cardImg && !own.test(String(html)) };
  }
  // The tags a social post page carries about itself (who posted it, caption, date).
  function socTags(doc, html, url) {
    const meta = n => { const m = doc.querySelector(`meta[property="${n}"], meta[name="${n}"]`); return m ? clean(m.getAttribute('content')) : ''; };
    const link = r => { const l = doc.querySelector(`link[rel="${r}"]`); return l ? l.getAttribute('href') || '' : ''; };
    const abs = u => { try { return u ? new URL(u, url).href : ''; } catch (e) { return ''; } };
    let authorUrl = abs(link('author')) || (/^https?:/.test(meta('article:author')) ? meta('article:author') : ''), published = meta('article:published_time') || meta('og:video:release_date') || '';
    const ld = [];
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const walk = o => {
          if (!o || typeof o !== 'object') return;
          if (Array.isArray(o)) return o.forEach(walk);
          ld.push([].concat(o['@type'] || []).join(' '));
          if (/(SocialMediaPosting|VideoObject|ImageObject|Article|BlogPosting|DiscussionForumPosting)/.test(ld[ld.length - 1])) {
            const a = [].concat(o.author || o.creator || [])[0];
            if (a && typeof a === 'object' && !authorUrl) authorUrl = abs(a.url || a['@id'] || '');
            if (!published) published = o.datePublished || o.uploadDate || o.dateCreated || '';
          }
          for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage']) if (o[k] && typeof o[k] === 'object') walk(o[k]);
        };
        walk(JSON.parse(s.textContent));
      } catch (e) { /* not readable */ }
    }
    const um = /"owner":\{[^{}]{0,200}?"username":"([A-Za-z0-9._]{1,30})"/.exec(html) || /"username":"([A-Za-z0-9._]{1,30})"/.exec(html);
    return { ogUrl: abs(meta('og:url')), canonical: abs(link('canonical')), authorUrl, ogType: meta('og:type'), title: meta('og:title'), desc: meta('og:description') || meta('description'),
      published: published && !isNaN(Date.parse(published)) ? new Date(published).toISOString() : '', ld: ld.join(' ').slice(0, 300), generator: meta('generator'), user: um ? um[1] : '' };
  }
  // Embedded Instagram, X, TikTok, Threads or Facebook posts on a website, and who posted each.
  function embedAccounts(doc) {
    const out = [], seen = new Set();
    const add = (u, text) => {
      if (typeof PP_SOCIAL === 'undefined' || !u) return;
      let a = PP_SOCIAL.fromUrl(u);
      // Instagram's embed code says "A post shared by Name (@handle)".
      const m = !a && /\(@([A-Za-z0-9._]{1,30})\)/.exec(text || '');
      if (!a && m && /instagram\.com/.test(u)) a = { key: ('instagram.com/' + m[1]).toLowerCase(), handle: '@' + m[1], url: 'https://www.instagram.com/' + m[1] + '/', plat: 'instagram.com', kind: 'account' };
      if (a && !seen.has(a.key)) { seen.add(a.key); out.push({ ...a, post: u.slice(0, 300) }); }
    };
    for (const b of doc.querySelectorAll('blockquote.instagram-media, blockquote.text-post-media')) add(b.getAttribute('data-instgrm-permalink') || b.getAttribute('data-text-post-permalink') || (b.querySelector('a[href]') || {}).href, b.textContent);
    for (const b of doc.querySelectorAll('blockquote.twitter-tweet')) { const ls = [...b.querySelectorAll('a[href*="/status/"]')]; add(ls.length ? ls[ls.length - 1].getAttribute('href') : '', b.textContent); }
    for (const b of doc.querySelectorAll('blockquote.tiktok-embed')) add(b.getAttribute('cite'), b.textContent);
    for (const f of doc.querySelectorAll('iframe[src*="facebook.com/plugins/post" i], iframe[src*="facebook.com/plugins/video" i]')) { try { add(new URL(f.getAttribute('src'), 'https://x/').searchParams.get('href'), ''); } catch (e) { /* skip */ } }
    for (const f of doc.querySelectorAll('iframe[src*="instagram.com/p/" i], iframe[src*="instagram.com/reel/" i]')) add(f.getAttribute('src'), '');
    return out.slice(0, 6);
  }
  // "Signs it was on purpose": things on their page that show they make money from it.
  function onPurpose(pf) {
    if (!pf || !pf.ok) return [];
    const out = [];
    if (pf.sells.product || pf.sells.cart || pf.sells.price) out.push('Selling something' + (pf.sells.price ? ': price ' + pf.sells.price : '') + (pf.sells.cart ? (pf.sells.price ? ' and' : ':') + ' an "Add to cart" or "Buy" button' : pf.sells.product && !pf.sells.price ? ': the page is a product listing' : ''));
    if (pf.ads.length) out.push('Ads on the page (' + pf.ads.join(', ') + ')');
    return out;
  }

  // ---------------------------------------------------------------- dates and damages
  // The firm names files Month.Day.Year_Subject_Lastname (6.26.21_Concert_Smith.jpg).
  // Older folders hold a day folder named the same way, so the folder name is the second try.
  // 4.104 (Keep in touch): more ways of writing the date. 7.7.20, 07.07.2020, 7-7-20, 7_7_20 and
  // 7 7 20 (the same mark both times), 2020-07-07 and 2020.07.07, and 8 digits at the very start of
  // the name: 11302026_Name.jpg (month-day-year) or 20261130_Name.jpg. Only real dates, never after
  // tomorrow, never before 1990. Camera numbers later in the name (P6A0464) are never dates.
  // dateHow(s) also says which way it was read, for Settings' "Try a file name".
  function dateHow(s) {
    s = String(s || '');
    const ok = (y, mo, d) => { if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990) return null; const dt = new Date(y, mo - 1, d); return dt.getMonth() === mo - 1 && dt.getDate() === d && dt <= new Date(Date.now() + DAY) ? dt : null; };
    let m = /^(\d{2})(\d{2})(\d{4})(?!\d)/.exec(s), dt;
    if (m && (dt = ok(+m[3], +m[1], +m[2]))) return { date: dt, how: 'month-day-year from "' + m[0] + '" at the start' };
    m = /^((?:19|20)\d{2})(\d{2})(\d{2})(?!\d)/.exec(s);
    if (m && (dt = ok(+m[1], +m[2], +m[3]))) return { date: dt, how: 'year-month-day from "' + m[0] + '" at the start' };
    const re = /(?:^|[^\d])(\d{1,2})([._\- ])(\d{1,2})\2(\d{2}|\d{4})(?=$|[^\d])/g;
    while ((m = re.exec(s))) { const y = m[4].length === 2 ? 2000 + +m[4] : +m[4]; if ((dt = ok(y, +m[1], +m[3]))) return { date: dt, how: 'month-day-year from "' + m[1] + m[2] + m[3] + m[2] + m[4] + '"' }; re.lastIndex = m.index + 1; }
    m = /(?:^|[^\d])((?:19|20)\d{2})([._\-])(\d{1,2})\2(\d{1,2})(?=$|[^\d])/.exec(s);
    if (m && (dt = ok(+m[1], +m[3], +m[4]))) return { date: dt, how: 'year-month-day from "' + m[1] + m[2] + m[3] + m[2] + m[4] + '"' };
    return null;
  }
  function dateIn(s) { const r = dateHow(s); return r ? r.date : null; }
  function pubDate(p) {
    if (!p) return null;
    const d = dateIn(p.name);
    if (d) return { date: d, from: 'the file name' };
    const last = String(p.folder || '').split('/').pop();
    // 2026-12-03: the registration date in the name ("reg by Neil on 2.3.15") is never the publish date.
    const bare = typeof FC !== 'undefined' && FC.withoutRegDate ? FC.withoutRegDate(last) : last;
    const h = dateHow(bare);
    if (!h) return null;
    // A date range ("1.3.12 - 12.23.12"): its first day is used, the earliest the photo can have
    // been published, so the 3-month window is never stretched.
    const range = /(\d{1,2}[._\-]\d{1,2}[._\-]\d{2,4})\s*(?:-|–|to|thru|through)\s*(\d{1,2}[._\-]\d{1,2}[._\-]\d{2,4})/i.exec(bare);
    const isRange = range && dateIn(range[1]) && dateIn(range[1]).getTime() === h.date.getTime();
    // last: the latest day it can have been published, so a late registration is only said when it is sure.
    return { date: h.date, last: isRange ? dateIn(range[2]) || new Date() : null, from: isRange ? 'the first day of the date range ' + range[1] + ' to ' + range[2] + ' in the folder name (the earliest it can have been published)' : 'the folder name ' + last };
  }
  // Bug check 6 (2026-12-17): November 30 plus 3 months used to roll over February's end and
  // land on March 2, which gave two days too many. A month with no such day ends on its last day.
  const addMonths = (d, n) => { const x = new Date(d), day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return x; };
  // One date format, made once (2026-12-24): making it again for every date took 2.6 seconds on 7,300 copies.
  const FMT = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  const fmt = d => isNaN(d) ? 'Invalid Date' : FMT.format(d);
  // lvl: ok · warn · bad · '' (not enough to say)
  // their = when their post went up ({ ms }, from postdate.js), when known (4.94).
  function damages(pub, reg, now = new Date(), their = null) {
    const r = damagesBase(pub, reg, now);
    const ms = their && their.ms;
    if (!pub && ms) return damagesNoPub(r, regDay(reg), reg, ms);
    if (!ms || !pub) return r;
    const td = new Date(ms), say = fmt(td);
    r.their = td;
    // Their copy went up before the photo was published: one of the two dates is wrong.
    if (ms < pub.date.getTime() - DAY) return { lvl: 'warn', title: 'Check the dates: their post came first', end: r.end, their: td, text: 'Their post went up ' + say + ', before the client\'s publish date (' + fmt(pub.date) + '). One of the two dates is wrong.' };
    // Registered late: their post's own date settles it.
    if (r.late) {
      if (ms > r.eff.getTime() + DAY) return { ...r, lvl: 'ok', title: 'Statutory: their copy went up after registration', short: 'Registered before their copy', text: r.text.replace(/, so statutory.*$/, '. Their post went up ' + say + ', after the registration, so statutory damages apply.') };
      // Only a date range is known: the photo may have come out late enough in it to be in time.
      if (pub.last && ms < r.eff.getTime() - DAY && !lateFor(r.eff, Math.min(pub.last.getTime(), ms))) return { ...r, late: false, title: 'Damages: unknown, publish day not known', short: 'Damages unknown: publish day not known', text: regName(reg) + ', registered ' + fmt(r.eff) + '. Their post went up ' + say + ', before that. Statutory damages still apply if the photo was published in the 3 months before the registration, and only a date range is known (' + fmt(pub.date) + ' to ' + fmt(pub.last) + ').' };
      if (ms < r.eff.getTime() - DAY) return { ...r, lvl: 'bad', title: 'Actual damages only', short: 'Actual damages only', text: r.text.replace(/, so statutory.*$/, '. Their post went up ' + say + ', before the registration, so only actual damages apply.') };
      r.text += ' Their post went up ' + say + ', about the same day. Check the dates.';
      return r;
    }
    if (r.lvl === 'unk' && (reg && (reg.va || reg.app)) && !r.eff) r.text = regName(reg) + ', but no registration date was found. Their post went up ' + say + '. Statutory damages apply if the certificate\'s effective date is on or before ' + say + (ms > r.end.getTime() ? '' : ', or if it was filed by ' + fmt(r.end)) + '. Check the date on the certificate.';
    else if (r.lvl === 'ok') r.text += ' Their post went up ' + say + '.';
    else r.text += ' Their post went up ' + say + '.';
    return r;
  }
  // Registered more than 3 months after this day.
  const lateFor = (eff, ms) => eff.getTime() > addMonths(new Date(ms), 3).getTime() + DAY;
  // 2026-12-28 (Ben: "Not every image we have will have a first pub"): no publish date, but the
  // registration date and their post's date can still settle it, whatever the publish date was.
  // Their post after the registration: statutory. The registration more than 3 months after their
  // post: actual only, because the photo was either out by then (so registered over 3 months late) or
  // not published yet (17 U.S.C. 412(1): registration has to come first). Their post in the 3 months
  // before the registration can be either, so nothing is said.
  function damagesNoPub(r, eff, reg, ms) {
    if (!eff) return r;
    const td = new Date(ms), dates = regName(reg) + ', registered ' + fmt(eff) + '. Their post went up ' + fmt(td) + ', ';
    if (ms > eff.getTime() + DAY) return { lvl: 'ok', title: 'Statutory: their copy went up after registration', short: 'Registered before their copy', eff, their: td, text: dates + 'after the registration, so statutory damages apply.' };
    if (lateFor(eff, ms)) return { lvl: 'bad', title: 'Actual damages only', short: 'Actual damages only', eff, their: td, text: dates + 'more than 3 months before the registration, so only actual damages apply, whatever day the photo was first published.' };
    return r;
  }
  // The registration's effective date, when PageProof found one ("reg 11.3.20" in the folder name,
  // or typed in). Kept as "2020-11-03".
  const regDay = reg => { const m = reg && /^(\d{4})-(\d{2})-(\d{2})$/.exec(reg.date || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const regName = reg => reg.va ? 'Registered (' + reg.va + ')' : reg.app ? 'Applied (' + reg.app + ')' : 'Registered';
  // 2026-12-01 (Ben: "We only want to put what we are sure of"): lvl 'unk' = PageProof can't be
  // sure which damages apply (no registration found, or no registration date). It never says
  // "Actual only" unless the dates prove it.
  // 17 U.S.C. 412: statutory damages need registration within 3 months of first publication, or
  // before the infringement began.
  function damagesBase(pub, reg, now) {
    if (!pub) return { lvl: '', title: 'Publish date not known', text: 'Files named Month.Day.Year_Subject_Lastname (like 6.26.21_Concert_Smith.jpg) show the dates here.' };
    const end = addMonths(pub.date, 3);
    const eff = regDay(reg);
    if (!reg || !(reg.va || reg.app || eff)) {
      if (now <= end) return { lvl: 'warn', title: 'Not registered yet, still time', short: 'Not registered yet, still time', end, text: 'No registration number found yet. Filing within 3 months of publishing keeps statutory damages.' };
      return { lvl: 'unk', title: 'Damages: unknown, registration not found', short: 'Damages unknown: registration not found', end, text: 'PageProof found no registration number or date for this photo, so it can\'t say which damages apply. Put the number and the registration date in the name of the photo\'s folder or a folder above it (like "1-12345678901 reg 11.3.20"), or add them here.' };
    }
    if (eff && eff.getTime() <= end.getTime() + DAY) return { lvl: 'ok', title: 'Statutory: registered in time', short: 'Registered in time', end, eff, text: regName(reg) + ', registered ' + fmt(eff) + ': within 3 months of publishing (' + fmt(pub.date) + ').' };
    if (eff) return { lvl: 'unk', title: 'Statutory only if their copy went up after ' + fmt(eff), short: 'Damages unknown: when did their copy go up?', end, eff, late: true, text: regName(reg) + ', registered ' + fmt(eff) + '. That is more than 3 months after publishing (' + fmt(pub.date) + ', 3 months ended ' + fmt(end) + '), so statutory damages apply only if their copy went up after ' + fmt(eff) + '.' };
    return { lvl: 'unk', title: 'Damages: unknown, registration date not found', short: 'Damages unknown: no registration date', end, text: regName(reg) + ', but no registration date was found. Statutory damages apply if the certificate\'s effective date is on or before ' + fmt(end) + ', or before their copy went up. Type the date in the Copyright registration box above, or add it to the folder name (like "reg 11.3.20"), to get an answer.' };
  }

  // ---------------------------------------------------------------- Ready for legal?
  const bare = u => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/[#?].*$/, '').replace(/\/+$/, '').toLowerCase();
  // The newest saved capture of this page, from the capture log.
  function captureOf(log, url) {
    const b = bare(url);
    let best = null;
    for (const e of log || []) if (bare(e.url) === b && e.saves && e.saves.length) { const at = e.saves[e.saves.length - 1].at; if (!best || at > best) best = at; }
    return best;
  }
  // [ok, label, action?] for each step. ok: true · false · null (can't tell yet)
  function legal({ c, reg, pub, kind, hits, pf, capturedAt, their }) {
    const yt = pf && pf.ok && pf.yt && !pf.imgFound;
    // 4.94: their post's own date when known, else when PageProof first saw it.
    const theirMs = their && their.ms ? their.ms : c.firstSeen ? Date.parse(c.firstSeen) : NaN;
    const before = pub && theirMs ? pub.date.getTime() <= theirMs + DAY : null;
    const what = their && their.ms ? 'their post went up (' + fmt(new Date(their.ms)) + ')' : 'their copy was found';
    return [
      [!!capturedAt, capturedAt ? 'Page captured (' + fmt(new Date(capturedAt)) + ')' : 'Page not captured yet', capturedAt ? '' : 'capture'],
      [!!(reg && (reg.va || reg.app)), reg && (reg.va || reg.app) ? 'Registration number found (' + (reg.va || reg.app) + ')' : 'No registration number found', ''],
      [kind ? !hits.some(h => h.lvl === 'stop') : false, !kind ? 'Kind of site not picked yet' : hits.some(h => h.lvl === 'stop') ? 'A firm rule says stop' : 'Firm rules checked', kind ? '' : 'kind'],
      [pf && pf.ok ? !yt : null, !pf ? 'Their page not read yet' : !pf.ok ? 'Their page could not be read (' + pf.why + ')' : yt ? 'Looks like a YouTube embed' : 'Not a YouTube embed', !pf || !pf.ok ? 'readpage' : ''],
      [before, before === null ? 'Publish date not known' : before ? 'Published before ' + what : what.replace(/^./, x => x.toUpperCase()) + ' BEFORE the publish date. Check the date.', ''],
    ];
  }

  // ---------------------------------------------------------------- POOL photos (shared with other papers)
  const short = d => (d.getMonth() + 1) + '.' + d.getDate() + '.' + String(d.getFullYear()).slice(2);
  const POOL = /(^|[_\s.-])POOL([_\s.-]|$)/;
  const isPool = name => POOL.test(String(name || ''));

  return { KINDS, KIND_NAME, LVL, guessKind, rules, readPage, wallPage, adultSigns, onPurpose, pubDate, dateIn, dateHow, damages, legal, captureOf, isPool, fmt, short, fileKey, creditNear, AGENCY };
})();
if (typeof module !== 'undefined') module.exports = PP_CHECKS;
