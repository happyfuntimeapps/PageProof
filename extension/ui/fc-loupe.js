// A round zoom lens over BOTH pictures at the same spot: One at a time (4.104) and the copy details
// window (2026-12-23, Ben's pick 5).
// Point at either picture: each gets a lens 3x bigger at the same place (counted as a share of
// the picture, so it works when the two are different sizes). Scroll the mouse wheel to zoom
// more or less (2x to 8x). Hold Z to keep the lenses where they are while you move away.
(() => {
  const R = 90;                  // lens radius in px
  const L = { z: 3, hold: false, fx: -1, fy: -1, on: false };
  const PIC = '.rvn-pics.pair .pic, #drawer .pair > .frame', PAIR = '.rvn-pics.pair, #drawer .pair';
  const pics = () => [...document.querySelectorAll(PIC)];
  const box = img => {           // where the picture really sits inside its frame (object-fit: contain)
    const r = img.getBoundingClientRect(), nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !nh || !r.width || !r.height) return null;
    const k = Math.min(r.width / nw, r.height / nh), w = nw * k, h = nh * k;
    return { x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2, w, h, fx: r.left, fy: r.top };
  };
  function lens(pic) {
    let d = pic.querySelector(':scope > .loupe');
    if (!d) {
      const img = pic.querySelector(':scope > img'); if (!img) return null;
      d = document.createElement('div'); d.className = 'loupe'; d.setAttribute('aria-hidden', 'true');
      const c = img.cloneNode(false); c.removeAttribute('data-our'); c.alt = ''; d.appendChild(c);
      const t = document.createElement('span'); t.className = 'lz num'; d.appendChild(t);
      pic.appendChild(d);
    }
    return d;
  }
  function draw() {
    for (const pic of pics()) {
      const img = pic.querySelector(':scope > img'), b = img && box(img), d = lens(pic);
      if (!d) continue;
      if (!L.on || !b || L.fx < 0 || L.fx > 1 || L.fy < 0 || L.fy > 1) { d.hidden = true; continue; }
      d.hidden = false;
      const cx = b.x + L.fx * b.w - b.fx, cy = b.y + L.fy * b.h - b.fy;   // lens centre inside the frame
      d.style.left = (cx - R) + 'px'; d.style.top = (cy - R) + 'px';
      const c = d.firstChild, W = b.w * L.z, H = b.h * L.z;
      c.style.width = W + 'px'; c.style.height = H + 'px';
      c.style.left = (R - L.fx * W) + 'px'; c.style.top = (R - L.fy * H) + 'px';
      d.lastChild.textContent = L.z + '×';
    }
    document.querySelectorAll(PAIR).forEach(p => p.classList.toggle('lensheld', L.on && L.hold));
  }
  const at = e => { const pic = e.target.closest && e.target.closest(PIC); if (!pic || e.target.closest('button,.ptag')) return null; const img = pic.querySelector(':scope > img'); return img && box(img); };
  document.addEventListener('pointermove', e => {
    if (L.hold) return;
    const b = at(e);
    if (!b) { if (L.on) { L.on = false; draw(); } return; }
    L.fx = (e.clientX - b.x) / b.w; L.fy = (e.clientY - b.y) / b.h; L.on = true; draw();
  }, { passive: true });
  document.addEventListener('wheel', e => {
    if (!L.on || !(L.hold || at(e))) return;
    e.preventDefault();
    L.z = Math.max(2, Math.min(8, L.z + (e.deltaY < 0 ? 1 : -1))); draw();
  }, { passive: false });
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
  document.addEventListener('keydown', e => { if ((e.key === 'z' || e.key === 'Z') && !typing(e) && !e.ctrlKey && !e.metaKey && L.on) { L.hold = true; draw(); } });
  document.addEventListener('keyup', e => { if (e.key === 'z' || e.key === 'Z') { L.hold = false; draw(); } });
  window.addEventListener('blur', () => { L.hold = false; L.on = false; draw(); });
  window.PP_LOUPE = { state: L, draw };
})();
