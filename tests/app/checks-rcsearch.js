// Right-click › Find copies of it (Ben, 2026-12-28): Google Lens said "No image at the URL" now and
// then, because it only got the picture's web address. The search sites get the picture itself now.
// Pretend Google, Yandex and Bing pages; the menu click is sent to PageProof's own menu listener.
const { start } = require('./h.js');
const fs = require('fs'), os = require('os'), path = require('path'), https = require('https'), { execFileSync } = require('child_process');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  // A small pretend internet: every site name goes to this one local server.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pprc-')), key = dir + '/k.pem', crt = dir + '/c.pem';
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '2', '-subj', '/CN=news.example'], { stdio: 'ignore' });
  const asked = [], posts = [];
  let robot = false, box = true, jpg = null, webp = null;
  const srv = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, (q, r) => {
    const h = q.headers.host, u = 'https://' + h + q.url;
    const html = body => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>x</title><body>' + body); };
    const pic = (type, body) => { r.setHeader('content-type', type); r.end(body); };
    if (h === 'news.example') {
      if (u.includes('blocked')) { r.statusCode = 403; return r.end('no'); }
      if (u.includes('.webp')) return pic('image/webp', webp);
      if (u.includes('.jpeg')) return pic('image/jpeg', jpg);
      return html('a story');
    }
    if (q.url.includes('favicon')) { r.statusCode = 404; return r.end(); }
    asked.push(u);
    if (/google/.test(h)) {
      if (q.method === 'POST' && u.includes('/v3/upload')) { const got = []; q.on('data', d => got.push(d)); q.on('end', () => { posts.push(Buffer.concat(got)); html('google results'); }); return; }
      if (robot && u.includes('/imghp')) { r.statusCode = 302; r.setHeader('location', '/sorry/index'); return r.end(); }
      return html(u.includes('/sorry') ? 'Our systems have detected unusual traffic <form id="captcha-form"></form>' : 'google page');
    }
    const name = /yandex/.test(h) ? 'yandex' : 'bing';
    html(box && !/[?&](url|q)=/.test(u) ? `<input type=file accept="image/*" id=sb_fileinput onchange="document.title='${name} got ' + this.files[0].size + ' ' + this.files[0].name; history.pushState(0, '', '?cbir_id=1')">` : 'no box');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const ext = path.resolve(__dirname, '../../extension');
  const rules = ['news.example', '*.google.com', 'yandex.com', 'www.bing.com'].map(h => 'MAP ' + h + ':443 127.0.0.1:' + srv.address().port).join(',');
  const { ctx, sw } = await start({ args: ['--headless=new', '--disable-extensions-except=' + ext, '--load-extension=' + ext, '--no-sandbox', '--ignore-certificate-errors', '--no-proxy-server', '--host-resolver-rules=' + rules] });
  const png = await sw.evaluate(async () => {
    const c = new OffscreenCanvas(300, 200), g = c.getContext('2d'); g.fillStyle = '#a33'; g.fillRect(0, 0, 300, 200);
    const b = async type => { const u = new Uint8Array(await (await c.convertToBlob({ type })).arrayBuffer()); return btoa(String.fromCharCode(...u)); };
    return { jpg: await b('image/jpeg'), webp: await b('image/webp') };
  });
  jpg = Buffer.from(png.jpg, 'base64'); webp = Buffer.from(png.webp, 'base64');

  const page = await ctx.newPage();
  await page.goto('https://news.example/story');
  const click = (id, srcUrl) => sw.evaluate(async ([id, srcUrl]) => {
    const [tab] = await chrome.tabs.query({ url: 'https://news.example/*' });
    chrome.contextMenus.onClicked.dispatch({ menuItemId: id, mediaType: 'image', srcUrl, frameId: 0, pageUrl: tab.url }, tab);
  }, [id, srcUrl]);
  const until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise(r => setTimeout(r, 150)); } return false; };
  const tidy = async () => { for (const p of ctx.pages()) if (/google|yandex|bing/.test(p.url())) await p.close(); asked.length = posts.length = 0; };
  const left = () => sw.evaluate(async () => Object.keys(await chrome.storage.session.get(null)).filter(k => k.startsWith('rcPic:')).length);
  const P = 'https://news.example/p.jpeg?quality=51&resize=900,802';

  await click('revGoogle', P);
  ok(await until(() => posts.length), 'Google Lens: the picture is uploaded');
  ok(posts[0] && posts[0].includes(jpg) && posts[0].includes('filename="photo.jpg"'), 'it is the untouched picture, under a plain name');
  ok(!asked.some(u => u.includes('uploadbyurl')), 'Google is never given the web address');
  await new Promise(r => setTimeout(r, 1500));
  ok(posts.length === 1 && await left() === 0, 'it is sent once, and nothing is kept behind');
  await tidy();
  await click('revGoogle', P);
  ok(await until(() => posts.length), 'the same picture again, after closing the tab: works again');
  await tidy();

  await click('revGoogle', 'https://news.example/p.webp');
  ok(await until(() => posts.length) && posts[0].includes('image/jpeg') && !posts[0].includes('WEBPVP8'), 'a WebP picture goes as a JPG');
  await tidy();

  robot = true;
  await click('revGoogle', P);
  ok(await until(() => asked.some(u => u.includes('/sorry'))), 'Google asks for a robot check first');
  await new Promise(r => setTimeout(r, 1500));
  ok(!posts.length && await left() === 1, 'the picture waits');
  robot = false;
  await ctx.pages().find(p => p.url().includes('/sorry')).goto('https://www.google.com/imghp?hl=en');
  ok(await until(() => posts.length), 'after the robot check it is uploaded');
  await tidy();

  await click('revAll', P);
  const titles = async () => (await Promise.all(ctx.pages().map(p => p.title().catch(() => '')))).join('|');
  ok(await until(async () => { const t = await titles(); return posts.length && t.includes('yandex got ' + jpg.length + ' photo.jpg') && t.includes('bing got ' + jpg.length + ' photo.jpg'); }, 25000), 'All three: Google, Yandex and Bing each get the picture (' + await titles() + ')');
  await tidy();

  await click('revGoogle', 'https://news.example/blocked.jpeg?a=1&b=2,3');
  ok(await until(() => asked.some(u => u.includes('uploadbyurl'))), 'a picture PageProof may not download: falls back to the web address');
  ok(asked.some(u => new URL(u).searchParams.get('url') === 'https://news.example/blocked.jpeg?a=1&b=2,3'), 'with the whole address passed on intact');
  await tidy();
  box = false;
  await click('revYandex', P);
  ok(await until(() => asked.some(u => u.includes('yandex') && new URL(u).searchParams.get('url') === P), 30000), 'Yandex without its upload box: falls back to the web address');
  await tidy();
  await click('revGoogle', 'data:image/jpeg;base64,' + png.jpg);
  ok(await until(() => posts.length), 'a picture with no web address at all can be searched too');
  await ctx.close().catch(() => {});
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
