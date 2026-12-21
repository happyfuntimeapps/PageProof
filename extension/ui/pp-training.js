// Training round (big batch #32, 2026-12-01): 20 made-up copies for a new team member. They answer
// each one (Stolen, Licensed, Remove, Check later), then see where their answers differ from the
// trainer's and why. Nothing real changes: no copy, list or stat is touched. Turned on and off in
// Settings › Backups and team (off by default); when on, Tools shows it.
// The pictures are drawn here (shapes and colours), never real photos.
const TRAIN_ANS = { stolen: 'Stolen', licensed: 'Licensed', removed: 'Remove', later: 'Check later' };
// [site, what the page is, how their picture differs, the trainer's answer, why]
const TRAIN_SET = [
  ['dailynews-example.com', 'A news story, no photo credit', 'same', 'stolen', 'The same photo, used without a credit or a license.'],
  ['citylife-blog.example', 'A blog post', 'crop', 'stolen', 'Cropped tight, but it is still your client\'s photo. A crop is a copy.'],
  ['posterprints.example', 'A shop selling it as a poster', 'mirror', 'stolen', 'Flipped left to right is still the same photo, and selling it makes the claim stronger.'],
  ['weekend-mag.example', 'A magazine article', 'gray', 'stolen', 'Black and white is only a filter. The photo is the same.'],
  ['newsfeed-example.net', 'A news list with small pictures', 'small', 'stolen', 'A small picture is still a copy, even at 160 pixels.'],
  ['photohub.example', 'A gallery page with their own logo', 'logo', 'stolen', 'Their logo stamped on top doesn\'t make it theirs.'],
  ['eventpics.example', 'Another photographer\'s gallery', 'other', 'removed', 'Same event, but taken from a different spot at a different moment. It is not your client\'s photo.'],
  ['randomsite.example', 'An unrelated page', 'different', 'removed', 'A different photo. Only the colours are alike.'],
  ['sponsors-example.org', 'A press page', 'wall', 'removed', 'Only the sponsor wall behind the people lines up. The people and the moment are different.'],
  ['agency-example.com', 'Listed under "Where this client sells"', 'same', 'licensed', 'Your client sells through this agency, so this copy is licensed.'],
  ['clientmedia-example.com', 'Your client\'s own website', 'same', 'licensed', 'It is your client\'s own site.'],
  ['social.example/@clientmedia', 'Your client\'s own social account', 'crop', 'licensed', 'Your client posted it themselves.'],
  ['forum-example.net', 'A discussion forum thread', 'same', 'removed', 'Forums are never pursued, so a forum copy is removed.'],
  ['social.example/@cityofficial', 'A government official\'s account', 'same', 'removed', 'Government accounts are never pursued.'],
  ['collage-example.com', 'A collage of 4 pictures', 'collage', 'stolen', 'Your client\'s photo is one of the four. Part of a collage is still a copy.'],
  ['phonestory.example', 'A screenshot of a phone', 'phone', 'stolen', 'A screenshot of the photo is still the photo.'],
  ['darkstage.example', 'A dark concert photo', 'dark', 'removed', 'Only the dark background is alike. The shapes don\'t line up.'],
  ['tshirt-shop.example', 'A T-shirt with the photo printed on it', 'shirt', 'stolen', 'Printed on a product for sale: a strong claim.'],
  ['partner-example.com', 'A licensed partner listed for this client', 'same', 'licensed', 'This partner is on the client\'s list of sites with permission.'],
  ['localpaper-example.com', 'A news story that credits your client, site not on the client\'s list', 'same', 'later', 'The credit is printed, but the site isn\'t on the client\'s list. Ask the client before marking it Stolen.'],
];
const TR = { i: 0, ans: [], pics: null, done: false };
function trainDraw(seed, w, h) {
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, `hsl(${Math.floor(r() * 360)} 40% 30%)`); g.addColorStop(1, `hsl(${Math.floor(r() * 360)} 50% 70%)`);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { x.fillStyle = `hsl(${Math.floor(r() * 360)} 65% ${Math.floor(25 + r() * 55)}%)`; x.beginPath(); x.arc(r() * w, r() * h, 6 + r() * w / 9, 0, 7); x.fill(); }
  return c;
}
// Their picture, made from yours as the scenario says.
function trainTheirs(kind, ours, n) {
  const W = 480, H = 320, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  if (kind === 'same' || kind === 'logo') { x.drawImage(ours, 0, 0, W, H); if (kind === 'logo') { x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(W - 170, H - 52, 160, 40); x.fillStyle = '#B10E1C'; x.font = 'bold 22px sans-serif'; x.fillText('PHOTOHUB', W - 158, H - 24); } }
  else if (kind === 'crop') x.drawImage(ours, ours.width * 0.25, ours.height * 0.2, ours.width * 0.5, ours.height * 0.6, 0, 0, W, H);
  else if (kind === 'mirror') { x.translate(W, 0); x.scale(-1, 1); x.drawImage(ours, 0, 0, W, H); }
  else if (kind === 'gray') { x.filter = 'grayscale(1)'; x.drawImage(ours, 0, 0, W, H); }
  else if (kind === 'small') { c.width = 160; c.height = 107; c.getContext('2d').drawImage(ours, 0, 0, 160, 107); }
  else if (kind === 'other') { const o = trainDraw(9000 + n, W, H); x.drawImage(ours, 40, 30, W, H); x.globalAlpha = 0.7; x.drawImage(o, 0, 0); }
  else if (kind === 'different' || kind === 'dark') { const o = trainDraw(7000 + n, W, H); x.drawImage(o, 0, 0); if (kind === 'dark') { x.fillStyle = 'rgba(0,0,0,.75)'; x.fillRect(0, 0, W, H); } }
  else if (kind === 'wall') { x.drawImage(trainDraw(5000 + n, W, H), 0, 0); x.fillStyle = '#1C3D6E'; for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { x.fillRect(20 + i * 76, 20 + j * 60, 60, 24); } }
  else if (kind === 'collage') { const o = [trainDraw(11 + n, W / 2, H / 2), ours, trainDraw(12 + n, W / 2, H / 2), trainDraw(13 + n, W / 2, H / 2)]; o.forEach((im, i) => x.drawImage(im, (i % 2) * W / 2, Math.floor(i / 2) * H / 2, W / 2 - 2, H / 2 - 2)); }
  else if (kind === 'phone') { x.fillStyle = '#111'; x.fillRect(150, 0, 180, H); x.drawImage(ours, 160, 60, 160, 107); x.fillStyle = '#eee'; x.fillRect(160, 180, 160, 10); x.fillRect(160, 200, 120, 10); }
  else if (kind === 'shirt') { x.fillStyle = '#E8E8E8'; x.beginPath(); x.moveTo(140, 20); x.lineTo(340, 20); x.lineTo(430, 90); x.lineTo(380, 130); x.lineTo(350, 110); x.lineTo(350, 310); x.lineTo(130, 310); x.lineTo(130, 110); x.lineTo(100, 130); x.lineTo(50, 90); x.closePath(); x.fill(); x.drawImage(ours, 170, 110, 140, 94); }
  return c.toDataURL('image/jpeg', 0.85);
}
function trainPics() {
  if (TR.pics) return TR.pics;
  TR.pics = TRAIN_SET.map((t, n) => { const o = trainDraw(101 + n * 37, 600, 400); return { ours: o.toDataURL('image/jpeg', 0.85), theirs: trainTheirs(t[2], o, n) }; });
  return TR.pics;
}
V.training = async () => {
  const on = !!(await api.storage.local.get('ppTraining')).ppTraining;
  const hd = head('Tools', 'Training round', '', '');
  if (!on) return `${hd}<div class="rvn kpn">${ppEmpty(ic('ideas', 32), 'The training round is off', 'Twenty made-up copies to practise answering, with the reason for each one. Turn it on in Settings › Backups and team.', '<a class="btn kbtn primary" href="#backups">Open Backups and team</a>', { id: 'trOff' })}</div>`;
  const P = trainPics(), n = TRAIN_SET.length;
  if (TR.done) {
    const right = TR.ans.filter((a, i) => a === TRAIN_SET[i][3]).length;
    const diff = TRAIN_SET.map((t, i) => ({ t, i, a: TR.ans[i] })).filter(x => x.a !== x.t[3]);
    return `${hd}<div class="rvn kpn tr"><section class="card pad" id="trDone"><div class="kh2">You matched the trainer on ${right} of ${n}</div>
      <p class="kmuted">${diff.length ? 'Here is where your answers differ from the trainer\'s, and why. Nothing real was changed.' : 'Every answer matches the trainer\'s. Nothing real was changed.'}</p>
      ${diff.map(({ t, i, a }) => `<div class="trd"><span class="trp"><img src="${P[i].ours}" alt="Your client's photo"><img src="${P[i].theirs}" alt="Their picture"></span><span class="kn1"><b>${i + 1}. ${esc(t[0])}</b><span class="kfaint">${esc(t[1])}</span><span>You: <b>${esc(TRAIN_ANS[a] || '-')}</b> · Trainer: <b>${esc(TRAIN_ANS[t[3]])}</b></span><span>${esc(t[4])}</span></span></div>`).join('')}
      <div class="row" style="gap:8px;margin-top:12px"><button class="btn primary kbtn" data-act="trainagain">Start again</button></div></section></div>`;
  }
  const i = TR.i, t = TRAIN_SET[i];
  return `${hd}<div class="rvn kpn tr"><section class="card pad" id="trCard"><div class="kh2">Copy ${i + 1} of ${n} <span class="kfaint">made up for practice · nothing real changes</span></div>
    <div class="trpair"><figure><img src="${P[i].ours}" alt="Your client's photo"><figcaption>Your client's photo</figcaption></figure><figure><img src="${P[i].theirs}" alt="Their picture"><figcaption>Their picture</figcaption></figure></div>
    <div class="trsite"><b>${esc(t[0])}</b><span class="kfaint">${esc(t[1])}</span></div>
    <div class="row trbtns" style="gap:8px">${Object.entries(TRAIN_ANS).map(([k, l]) => `<button class="btn kbtn ${k === 'stolen' ? 'stolen' : k === 'licensed' ? 'licensed' : ''}" data-act="trainans" data-v="${k}">${esc(l)}</button>`).join('')}</div></section></div>`;
};
Object.assign(ACTS, {
  trainans: v => { TR.ans[TR.i] = v; if (TR.i < TRAIN_SET.length - 1) TR.i++; else { TR.done = true; api.storage.local.set({ ppTrainLast: { at: new Date().toISOString(), right: TR.ans.filter((a, i) => a === TRAIN_SET[i][3]).length, of: TRAIN_SET.length } }).catch(() => {}); } render(true); },
  trainagain: () => { TR.i = 0; TR.ans = []; TR.done = false; render(true); },
  trainon: async (v, el) => { await api.storage.local.set({ ppTraining: !!el.checked }); toast(el.checked ? 'Training round on: it is in Tools.' : 'Training round off.'); render(true); },
});
// The Tools card, shown only while the training round is on.
async function trainToolCard() {
  const st = await api.storage.local.get(['ppTraining', 'ppTrainLast']).catch(() => ({}));
  if (!st.ppTraining) return '';
  const L = st.ppTrainLast;
  return `<a class="card tn-tile" id="trTool" href="#training">${kSq(KC.amber, ic('ideas', 26), 48)}<span class="kn1"><b>Training round</b><span class="w">Answer 20 made-up copies, then see where you differ from the trainer and why. Nothing real changes.${L ? ` Last time: ${L.right} of ${L.of}.` : ''}</span><span class="tk">Takes: Nothing</span></span>${TLI.chev}</a>`;
}
