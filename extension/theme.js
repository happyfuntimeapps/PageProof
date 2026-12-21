// Light or dark for every PageProof page. Light is the default; the choice is shared by all pages
// (the switch sits in the top bar of the full PageProof page) and changes open pages straight away.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const root = document.documentElement;
  // Shown inside the full PageProof page? Then the page's own logo line is left out (the menu has it).
  try { if (window.top !== window) root.classList.add('framed'); } catch (e) { root.classList.add('framed'); }
  const set = t => { root.dataset.theme = t === 'dark' ? 'dark' : 'light'; };
  // A quick first guess from this page's own memory, so the page doesn't flash white first.
  try { set(localStorage.getItem('pp-theme2') || 'light'); } catch (e) { set('light'); }
  try {
    api.storage.local.get('ppTheme').then(r => { set(r.ppTheme); try { localStorage.setItem('pp-theme2', r.ppTheme || 'light'); } catch (e) { /* blocked */ } });
    api.storage.onChanged.addListener(ch => { if (ch.ppTheme) { set(ch.ppTheme.newValue); try { localStorage.setItem('pp-theme2', ch.ppTheme.newValue || 'light'); } catch (e) { /* blocked */ } } });
  } catch (e) { /* not inside the extension */ }
  // The glass look (2026-12-21). Settings › General › Look › Glass: Auto (the default), Full, Light
  // or Off. Full = see-through cards plus a real blur on small menus; Light = the same look with no
  // blur at all; Off = the plain calm look. Auto picks Full on a Strong computer and Light on the
  // others (app.js saves which one in ppGlassAuto, from the same hardware check the searches use),
  // and Off when Windows asks for less see-through (Transparency effects off, High contrast).
  // A page that keeps stuttering drops its blur for two minutes (the reading guard below).
  const glass = { choice: 'auto', auto: 'light', tint: 'blue' };
  let bigSearch = false;   // a big search is in line or running (fcBgJobs): Auto stays on Light until it ends
  const lessSeeThrough = () => { try { return matchMedia('(prefers-reduced-transparency: reduce)').matches || matchMedia('(forced-colors: active)').matches || matchMedia('(prefers-contrast: more)').matches; } catch (e) { return false; } };
  const glassLevel = () => glass.choice === 'auto' ? (lessSeeThrough() ? 'off' : glass.auto === 'full' && !bigSearch ? 'full' : 'light') : glass.choice;
  const setGlass = () => {
    const lv = glassLevel();
    root.classList.toggle('glass', lv !== 'off');
    root.classList.toggle('glass-blur', lv === 'full' && !root.classList.contains('glass-ease'));
    root.dataset.gltint = glass.tint;
    root.dataset.glass = lv;
  };
  try { const c = JSON.parse(localStorage.getItem('pp-glass') || 'null'); if (c) Object.assign(glass, c); } catch (e) { /* first visit */ }
  setGlass();
  const keepGlass = () => { try { localStorage.setItem('pp-glass', JSON.stringify(glass)); } catch (e) { /* blocked */ } };
  try {
    api.storage.local.get(['ppGlass', 'ppGlassAuto', 'ppGlassTint', 'fcBgJobs']).then(r => {
      bigSearch = (r.fcBgJobs || []).length > 0;
      glass.choice = r.ppGlass || 'auto'; glass.auto = r.ppGlassAuto || 'light'; glass.tint = r.ppGlassTint || 'blue'; setGlass(); keepGlass();
    });
    api.storage.onChanged.addListener(ch => {
      if (ch.fcBgJobs) { const b = (ch.fcBgJobs.newValue || []).length > 0; if (b !== bigSearch) { bigSearch = b; setGlass(); } }
      if (!ch.ppGlass && !ch.ppGlassAuto && !ch.ppGlassTint) return;
      if (ch.ppGlass) glass.choice = ch.ppGlass.newValue || 'auto';
      if (ch.ppGlassAuto) glass.auto = ch.ppGlassAuto.newValue || 'light';
      if (ch.ppGlassTint) glass.tint = ch.ppGlassTint.newValue || 'blue';
      setGlass(); keepGlass();
    });
  } catch (e) { /* not inside the extension */ }
  try { for (const q of ['(prefers-reduced-transparency: reduce)', '(forced-colors: active)', '(prefers-contrast: more)']) matchMedia(q).addEventListener('change', setGlass); } catch (e) { /* old browser */ }
  // Reading guard: when this page has several long stalls close together (a big search working
  // hard, a slow laptop), the blur goes for two minutes. The look stays; only the blur is dropped.
  try {
    if (typeof PerformanceObserver === 'function' && PerformanceObserver.supportedEntryTypes && PerformanceObserver.supportedEntryTypes.includes('longtask')) {
      let stalls = [], easeTimer = 0;
      new PerformanceObserver(list => {
        if (!root.classList.contains('glass-blur') && !root.classList.contains('glass-ease')) return;
        const now = performance.now();
        for (const e of list.getEntries()) if (e.duration >= 120) stalls.push(now);
        stalls = stalls.filter(t => now - t < 10000);
        if (stalls.length >= 4) {
          stalls = []; root.classList.add('glass-ease'); setGlass();
          clearTimeout(easeTimer); easeTimer = setTimeout(() => { root.classList.remove('glass-ease'); setGlass(); }, 120000);
        }
      }).observe({ type: 'longtask' });
    }
  } catch (e) { /* no guard: the blur stays */ }
  // Close any open "more" menu when clicking anywhere else.
  document.addEventListener('click', e => {
    for (const d of document.querySelectorAll('details.more[open]')) if (!d.contains(e.target)) d.open = false;
  });
  // 4.124 Mac support: on a Mac, the Windows words in PageProof's pages say the Mac thing instead
  // (Ctrl+V = ⌘V, File Explorer = Finder, the folder window's Select Folder button = Select).
  // Only text PageProof itself shows is changed, never a captured page.
  try {
    const nav = navigator, plat = String((nav.userAgentData && nav.userAgentData.platform) || nav.platform || '');
    if (/mac/i.test(plat) || /Macintosh|Mac OS X/.test(nav.userAgent || '')) {
      const RULES = [
        [/Ctrl\+(\w), or Cmd\+\w on a Mac/g, '⌘$1'], [/\bCtrl\+(?=[A-Z0-9])/g, '⌘'], [/\bAlt\+Shift\+P\b/g, 'Option+Shift+P'],
        [/\bFile Explorer\b/g, 'Finder'], [/\bSelect Folder\b/g, 'Select']
      ];
      const TEST = /Ctrl\+|Alt\+Shift|File Explorer|Select Folder/;
      const fix = t => RULES.reduce((a, [re, to]) => a.replace(re, to), t);
      const ATTRS = ['title', 'placeholder', 'aria-label', 'data-why'];
      const walk = node => {
        if (node.nodeType === 3) { if (TEST.test(node.data)) node.data = fix(node.data); return; }
        if (node.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|IFRAME)$/.test(node.tagName)) return;
        for (const a of ATTRS) { const v = node.getAttribute(a); if (v && TEST.test(v)) node.setAttribute(a, fix(v)); }
        if (node.tagName === 'INPUT') return;
        if (!TEST.test(node.textContent || '') && !node.querySelector('[title],[placeholder],[aria-label],[data-why]')) return;
        for (const c of node.childNodes) walk(c);
      };
      const start = () => {
        walk(document.body || document.documentElement);
        new MutationObserver(list => { for (const m of list) { if (m.type === 'characterData') walk(m.target); else for (const n of m.addedNodes) walk(n); } })
          .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
    }
  } catch (e) { /* words stay as they are */ }
})();
