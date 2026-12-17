const { chromium } = require('playwright');
// Starts a real browser with PageProof loaded, for the checks in this folder.
const path = require('path').resolve(__dirname, '../../extension');
exports.start = async (opts = {}) => {
  const ctx = await chromium.launchPersistentContext('', { headless: false, args: ['--headless=new', `--disable-extensions-except=${path}`, `--load-extension=${path}`, '--no-sandbox'], viewport: { width: 1440, height: 900 }, ...opts });
  let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const id = sw.url().split('/')[2];
  // Site gone check: the pretend sites all "exist" unless a check says otherwise (never asks the real DNS).
  await ctx.route('https://dns.google/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ Status: (exports.goneHosts || []).some(h => r.request().url().includes('name=' + encodeURIComponent(h))) ? 3 : 0 }) }));
  // The "is the internet down?" look (ui/hardware.js ppNetDown) never goes out: up, unless a check sets netDown.
  await ctx.route(/^https:\/\/(www\.gstatic\.com\/generate_204|cp\.cloudflare\.com\/generate_204|www\.bing\.com\/favicon\.ico)/, r => exports.netDown ? r.abort('internetdisconnected') : r.fulfill({ status: 204, body: '' }));
  // The update bar (2026-12-16) never asks the real downloads page: it hears "you have the newest
  // version", unless a check sets exports.upJson (the updates.json answer) or exports.upFail.
  const mine = JSON.parse(require('fs').readFileSync(path + '/manifest.json', 'utf8')).version;
  await ctx.route(/happyfuntimeapps\/downloads/, r => {
    exports.upAsked = (exports.upAsked || 0) + 1;
    if (exports.upFail) return r.fulfill({ status: 404, body: 'Not found' });
    if (/version\.txt/.test(r.request().url())) return r.fulfill({ contentType: 'text/plain', body: (exports.upJson ? exports.upJson.latest : mine) + '\n' });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(exports.upJson || { latest: mine, versions: [] }) });
  });
  // Instagram's pace (one page every 30 seconds, 4.64) is off in the checks; checks-pace.js turns it on.
  await ctx.addInitScript(() => { globalThis.PP_PACE_GAP = 0; globalThis.PP_PACE_PAGE_GAP = 0; globalThis.PP_PACE_PIC_GAP = 0; });
  // The three questions after pressing Stolen (2026-12-16) answer Yes by themselves in the checks,
  // unless a check sets exports.stolenAsk (checks-stolenask.js does, to check the questions).
  if (!exports.stolenAsk) await ctx.addInitScript(() => { globalThis.PP_STOLEN_ASK_YES = true; });
  return { ctx, sw, id, url: p => `chrome-extension://${id}/${p}` };
};

// The pretend library gives a copy a different picture than its photo, so Compare can't line the
// two up (and since 2026-12-17 then makes no video). For a check that needs the video: make their
// picture of this one copy the same as the client's photo.
exports.samePic = (page, id) => page.evaluate(async id => {
  const c = FCD.copies.find(x => x.id === id), blob = await ourBlob(FCD.photos.get(c.photo));
  const url = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  const was = FC.thumbOf; c.img = '';
  FC.thumbOf = async r => (r && r.id === id ? url : was(r));
}, id);
