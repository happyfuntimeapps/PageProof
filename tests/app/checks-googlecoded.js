// Google's coded result links (4.110, Ben 2026-12-02): every result link became
// google.com/goto?url=<code>, so PageProof read 0 links off pages full of results. Now the
// details come from the page's own data (page, title, full picture, size), and coded links are
// otherwise asked where they go by the background (never opening the website).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SRC = fs.readFileSync(path.join(__dirname, '../../extension/rsearch.js'), 'utf8');
const BG = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
const W = fs.readFileSync(path.join(__dirname, '../../extension/fc-watch.js'), 'utf8');
const piece = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); if (i < 0 || j < 0) throw new Error('missing ' + a); return SRC.slice(i, j); };
const code = piece('  const OWN =', '\n') + '\n' + piece('  const realUrl =', '  // 4.37.2: Google') + piece('  const clean =', '\n') + '\n' + piece('  const RS_HOST =', '\n') + '\n' +
  piece('  const PLACEHOLDER', '  // Big enough') + piece('  const bigEnough', '\n') + '\n' + piece('  async function unGoto()', '  // 4.106.3: what a Google') + piece('  function genericLinks(', '  async function settle') + piece('  const VIS_UDMS', '\n') + '\n' + piece('  const onVisual', '\n') + '\n';
// A made-up page shaped like Google's (2026-12-02): coded links, details in a script.
const card = (id, n) => `<div class="DeNS1c" id="e-${id}" role="button"><a href="https://www.google.com/goto?url=CAES${n}xyz&gsessionid=abc" ping="/url?sa=t&url=CAES${n}xyz"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="200"><h3>Title ${n}</h3></a></div>`;
const data = (id, n, site, w, h) => `[0,"${id}",["https://encrypted-tbn0.gstatic.com/images?q\\u003dtbn:T${n}\\u0026s",${h},${w}],["https://img.${site}/p${n}.jpg?w\\u003d${w}",${h},${w}],null,0,{"22":0,"2003":[null,"x${n}","https://www.${site}/story-${n}/","Story \\u0026 title ${n}",null,null]}]`;
const PAGE = `<div id="search"><div id="rso">${card('AAA_1', 1)}${card('BBB-2', 2)}${card('CCC3', 3)}</div></div>
<script>var x={"k1":${data('CCC3', 3, 'third.org', 800, 600)},"k2":${data('AAA_1', 1, 'first.com', 1024, 682)},"k3":${data('BBB-2', 2, 'first.com', 640, 480)}};</script>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.route('**/*', r => r.request().url().startsWith('https://www.google.com/search') ? r.fulfill({ body: PAGE, contentType: 'text/html' }) : r.abort());
  await p.goto('https://www.google.com/search?udm=26');
  const sent = [];
  await p.exposeFunction('__sent', m => sent.push(m));
  const run = mode => p.evaluate(([c, mode]) => (new Function('mode', 'const engine = "google"; const send = async m => { window.__sent(m); return m.type === "rsGoto" ? Object.fromEntries(m.urls.map((u, i) => [u, "https://resolved.example/" + i])) : null; };\n' + c + '\nreturn mode === "data" ? googleData(false) : googleLinks(true);'))(mode), [code, mode]);
  const d = await run('data');
  ok(d.length === 3, 'the 3 results are read from the page\'s own details (' + d.length + ')');
  ok(d[0].url === 'https://www.first.com/story-1/' && d[1].url === 'https://www.first.com/story-2/' && d[2].url === 'https://www.third.org/story-3/', 'in the order the results are shown, not the order of the details');
  ok(d[0].img === 'https://img.first.com/p1.jpg?w=1024' && d[0].w === 1024 && d[0].h === 682, 'with the full-size picture and its width and height');
  ok(d[0].title === 'Story & title 1' && /encrypted-tbn0/.test(d[0].thumb), 'with the title (unescaped) and Google\'s small picture');
  const l = await run('links');
  ok(l.length === 3 && l.every(x => !/google\./.test(x.url)) && l.every(x => x.exact), 'Google results never come back as Google\'s own coded links');
  ok(!sent.some(m => m.type === 'rsGoto'), 'no extra questions to Google when the page\'s details are there');
  // Without the details: coded links are asked about.
  await p.evaluate(() => { for (const s of document.querySelectorAll('script')) s.remove(); });
  const l2 = await run('links');
  ok(sent.some(m => m.type === 'rsGoto' && m.urls.length === 3 && m.urls.every(u => /\/goto\?/.test(u))), 'without them, the coded links are sent to the background to be worked out');
  ok(l2.length === 3 && l2.every(x => /^https:\/\/resolved\.example\//.test(x.url)), 'and the worked-out addresses are read as results');
  // 2026-12-07 (Ben: Visual matches get worse further down): only the top 60 are kept, so the
  // scroll walk stops once the 60th result (with 10 more below it) has come into view.
  const many = n => '<div id="search"><div id="rso">' + Array.from({ length: n }, (_, i) => `<div style="height:300px"><a href="https://site${i}.example/p/${i}"><h3>R ${i}</h3></a></div>`).join('') + '</div></div>';
  const check = (q, n, y) => p.evaluate(async ([c, q, html, y]) => { history.replaceState(null, '', '/search?' + q); document.body.innerHTML = html; window.scrollTo(0, y < 0 ? document.querySelectorAll('#rso a')[-y - 1].getBoundingClientRect().top + scrollY - 200 : y); await new Promise(r => setTimeout(r, 50));
    return (new Function('const engine = "google"; const send = async () => null;\n' + c + '\nreturn visualEnough();'))(); }, [code, q, many(n), y]);
  ok(!(await check('udm=44', 100, 0)), 'Visual matches (udm=44 since 2026-12-10): not enough yet while the 60th result is still below the screen');
  ok(await check('udm=44', 100, -60), 'Visual matches: the scroll walk stops once the 60th result is on screen');
  ok(!(await check('udm=44', 65, -65)), 'a short Visual list is walked to the end');
  ok(!(await check('udm=48', 100, -60)), 'Exact matches are always walked in full (every link is kept)');
  ok(/n % 4 === 3 && visualEnough\(\)\) break/.test(SRC) && /\.slice\(0, VISUAL_MAX\)\.map\(\(l, i\) => \(\{ \.\.\.l, vr: i \+ 1 \}\)\)/.test(SRC), 'settle uses it, and each Visual result keeps its place in the list');
  await b.close();
  ok(/onBeforeRedirect\.addListener/.test(BG) && /type !== 'rsGoto'/.test(BG) && /ctrl\.abort\(\)/.test(BG), 'the background notes where a coded link redirects to and stops there (the website is never opened)');
  ok(/GOTO_OK\(d\.redirectUrl\)/.test(BG), 'a redirect through another Google link is followed to the website');
  ok(/type: 'rsGoto'/.test(W) && /async function readResultsInTab/.test(W), 'credit search and Breaking News (same reader) work out coded links too');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
