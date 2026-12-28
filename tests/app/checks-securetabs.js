// Quiet tabs never load an old http:// page (Ben, 2026-12-28): the browser's "this site doesn't
// support a secure connection" warning could bring the minimized searching window up.
const { start } = require('./h.js');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), http = require('http'), https = require('https'), { execFileSync } = require('child_process');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  // A small pretend internet: every address goes through this proxy, so real redirects happen.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pptls-')), key = dir + '/k.pem', crt = dir + '/c.pem';
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '2', '-subj', '/CN=pptest.example'], { stdio: 'ignore' });
  const asked = [];
  const page0 = (r, t) => { r.setHeader('content-type', 'text/html'); r.end('<title>' + t + '</title><h1>' + t + '</h1>'); };
  const go = (r, to) => { r.statusCode = 302; r.setHeader('location', to); r.end(); };
  const tls = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, (q, r) => {
    const h = q.headers.host;
    if (h.startsWith('down') && q.url === '/a') return go(r, 'http://down.pptest.example/b');
    if (h.startsWith('loop')) return go(r, 'http://loop.pptest.example/x');
    page0(r, 'secure page');
  });
  await new Promise(r => tls.listen(0, '127.0.0.1', r));
  const proxy = http.createServer((q, r) => { if (/pptest/.test(q.url)) asked.push(q.url); page0(r, 'old page'); });
  proxy.on('connect', (q, s) => {
    s.on('error', () => {});
    if (!/^(both|down|loop)\.pptest/.test(q.url)) return s.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
    const up = net.connect(tls.address().port, '127.0.0.1', () => { s.write('HTTP/1.1 200 OK\r\n\r\n'); up.pipe(s); s.pipe(up); });
    up.on('error', () => s.destroy());
  });
  await new Promise(r => proxy.listen(0, '127.0.0.1', r));
  // The flag (not ignoreHTTPSErrors) so the very first load of a new tab accepts the test certificate too.
  const ext = path.resolve(__dirname, '../../extension');
  const { ctx, url } = await start({ proxy: { server: 'http://127.0.0.1:' + proxy.address().port }, args: ['--headless=new', '--disable-extensions-except=' + ext, '--load-extension=' + ext, '--no-sandbox', '--ignore-certificate-errors'] });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const open = u => page.evaluate(async u => {
    const t0 = Date.now();
    const tab = await PP_SOCIAL.openQuiet(u, 8000);
    const now = await chrome.tabs.get(tab.id).catch(() => null);
    let text = ''; try { const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => document.body.innerText }); text = r.result; } catch (e) { text = 'not readable'; }
    PP_SOCIAL.closeQuiet(tab);
    return { url: now ? now.url : 'closed', text, ms: Date.now() - t0 };
  }, u);
  const a = await open('http://both.pptest.example/p?x=1');
  ok(a.url === 'https://both.pptest.example/p?x=1' && a.text === 'secure page', 'an http address opens as https (' + a.url + ')');
  const b = await open('http://nosecure.pptest.example/');
  ok(b.text === 'not readable' && b.ms < 7000, 'a site without https just counts as not readable, with no long wait (' + b.ms + ' ms)');
  const c = await open('https://down.pptest.example/a');
  ok(c.url === 'https://down.pptest.example/b' && c.text === 'secure page', 'a page that sends the tab on to http opens the https one instead (' + c.url + ')');
  const d = await open('https://loop.pptest.example/x');
  ok(d.url === 'closed' && d.ms < 7000, 'a site that keeps sending it back to http: the tab is closed (' + d.url + ', ' + d.ms + ' ms)');
  // (After a redirect the browser may already have started on the http one when it is swapped.)
  const first = asked.filter(u => /both|nosecure/.test(u));
  ok(!first.length, 'an http address is never asked for as http (' + first.join() + ')');
  await ctx.close().catch(() => {});
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
