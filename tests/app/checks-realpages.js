// Real saved pages (2026-12-10, Ben's pick 16): every page in tests/pages is read by the real
// reader, and what it finds must match its .json. A page goes there once a reader has been fixed
// from it (see tests/pages/README.md), so a fixed reader can never quietly break the same way
// again. Also checks the saved-page rules: scripts out, data blocks kept, a no-code rule on top.
// The pages are served by the check itself: no real website is asked.
const { start } = require('./h.js');
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const DIR = path.join(__dirname, '..', 'pages');
const list = kind => { try { return fs.readdirSync(path.join(DIR, kind)).filter(f => f.endsWith('.html')).map(f => ({ file: kind + '/' + f, html: fs.readFileSync(path.join(DIR, kind, f), 'utf8'), want: JSON.parse(fs.readFileSync(path.join(DIR, kind, f.replace(/\.html$/, '.json')), 'utf8')) })); } catch (e) { return []; } };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1400, height: 900 }, bypassCSP: true });
  const pages = [...list('profile').map(p => ({ ...p, kind: 'profile' })), ...list('postdate').map(p => ({ ...p, kind: 'postdate' }))];
  const byUrl = new Map(pages.map(p => [p.want.url, p]));
  await ctx.route(/^https:\/\/(?!dns\.google)/, r => { const p = byUrl.get(r.request().url()); return p ? r.fulfill({ contentType: 'text/html', body: p.html }) : r.fulfill({ status: 404, body: '' }); });
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await app.goto(url('app.html#help')); await app.waitForTimeout(1200);
  const reader = await app.evaluate(() => PP_SOCIAL.readProfileInTab.toString());
  const dateSrc = fs.readFileSync(path.join(__dirname, '../../extension/postdate.js'), 'utf8');
  const tab = await ctx.newPage();
  ok(pages.length >= 2, 'Pages found in tests/pages: ' + pages.map(p => p.file).join(', '));
  for (const p of pages) {
    await tab.goto(p.want.url);
    if (p.kind === 'profile') {
      const read = await tab.evaluate(src => (0, eval)('(' + src + ')')(''), reader);
      const f = await app.evaluate(([u, r]) => PP_SOCIAL.profileFacts(PP_SOCIAL.fromUrl(u), [{ kind: 'profile', ...r }]), [p.want.url, read]);
      const e = p.want.expect || {}, bad = [];
      if (e.name && f.name !== e.name) bad.push('name ' + JSON.stringify(f.name));
      if (e.followers && !(f.followers >= e.followers)) bad.push('followers ' + f.followers);
      if (e.verified && f.verified !== e.verified) bad.push('check ' + f.verified);
      if (e.type && f.type !== e.type) bad.push('type ' + f.type);
      if ('gone' in e && !!f.gone !== e.gone) bad.push('gone ' + !!f.gone);
      ok(!bad.length, p.file + ': account details read (' + (bad.length ? 'wrong: ' + bad.join(', ') : [f.name, f.followers, f.verified, f.type].join(' / ')) + ')');
    } else {
      const got = await tab.evaluate(src => { (0, eval)(src); const r = globalThis.PP_POSTDATE.readHere({}); const b = globalThis.PP_POSTDATE.combine(r.found.filter(x => x.from !== 'link')); return b && b.ms ? b.ms : (r.found.find(x => x.ms) || {}).ms || 0; }, dateSrc);
      const off = got ? Math.abs(got - Date.parse(p.want.day + 'T12:00:00Z')) / 864e5 : Infinity;
      ok(off <= 1.5, p.file + ': post date read as ' + (got ? new Date(got).toISOString().slice(0, 10) : 'nothing') + ', should be ' + p.want.day);
    }
  }
  // 2026-12-15 (Ben's problem page from an ASP.NET shop): the whole page sits inside one <form>,
  // and its picture must still count as the page's own. A real sign-up form's picture does not.
  {
    const src = fs.readFileSync(path.join(__dirname, '../../extension/revsearch.js'), 'utf8');
    const code = src.slice(src.indexOf('const smallForm'), src.indexOf('// Has the page any words or pictures'));
    const r = await app.evaluate(code => {
      const run = h => new Function('doc', code + '; return pagePictures(doc, "https://shop.example/art/1", false);')(new DOMParser().parseFromString(h, 'text/html'));
      return {
        wrap: run('<html><body><form id="form"><header><img src="/Images/shop-logo"></header><h1>Harbour at dawn, 1980</h1><img src="https://cdn.example/art/1001_1.jpg" alt="x" class="img-responsive"></form></body></html>'),
        small: run('<html><body><h1>Story</h1><form class="signup"><img src="https://cdn.example/join-us.jpg"></form></body></html>')
      };
    }, code);
    ok(r.wrap.includes("https://cdn.example/art/1001_1.jpg"), 'A page inside one big <form> (ASP.NET sites) still gives its own picture: ' + JSON.stringify(r.wrap));
    ok(!r.small.includes('https://cdn.example/join-us.jpg'), 'A picture inside a small sign-up form is still not the page\'s own');
  }
  // Saved pages: scripts out, data blocks (JSON, never run) kept when asked, a no-code rule on top.
  const d = await app.evaluate(() => {
    const h = '<html><head><script>bad()</script><script type="application/json">{"creation_time":1}</script><script type="application/ld+json" src="x.js">{"datePublished":"2020-01-01"}</script></head><body><img src=x onerror="bad()"><p>p</p></body></html>';
    return { data: PP_SELF.defuse(h, { data: true }), plain: PP_SELF.defuse(h) };
  });
  ok(!/bad\(\)/.test(d.data) && /creation_time/.test(d.data) && /datePublished/.test(d.data) && !/src="x\.js"/.test(d.data) && /script-src 'none'/.test(d.data), 'A saved reader page keeps its data blocks (where dates and numbers live) but no code');
  ok(!/<script/.test(d.plain) && /<p>p<\/p>/.test(d.plain), 'A saved search page keeps no script at all');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
