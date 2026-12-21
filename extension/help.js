// Help pages inside PageProof (Tutorial, Checking a pack). They used to open on GitHub; now they
// ship in the extension (help/*.md), work offline and always match the installed version.
// Pages: help.html?d=tutorial or ?d=verifying, plus #heading-name to jump to a section.
(() => {
  const DOCS = { tutorial: 'help/TUTORIAL.md', verifying: 'help/VERIFYING.md' };
  const doc = new URLSearchParams(location.search).get('d') === 'verifying' ? 'verifying' : 'tutorial';
  document.getElementById(doc === 'verifying' ? 'navVerifying' : 'navTutorial').classList.add('on');

  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Same section names as GitHub made them, so old links like #16-search-many-pictures... still land.
  const slug = t => t.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
  const link = href => {
    const m = /^(TUTORIAL|VERIFYING)\.md(#.*)?$/i.exec(href);
    if (m) return 'help.html?d=' + m[1].toLowerCase() + (m[2] || '');
    if (/^#/.test(href)) return href;
    return /^https:\/\//.test(href) ? href : '#';
  };
  const inline = s => {
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = esc(s)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, h) => { const u = link(h.replace(/&amp;/g, '&')); return '<a href="' + esc(u) + '"' + (/^https:/.test(u) ? ' target="_blank" rel="noopener"' : '') + '>' + t + '</a>'; })
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>' + esc(codes[+i]) + '</code>');
  };

  function render(md) {
    const lines = md.replace(/\r/g, '').split('\n');
    const out = [];
    let i = 0;
    const isList = l => /^\s*([-*]|\d+\.)\s+/.test(l);
    while (i < lines.length) {
      const l = lines[i];
      if (/^```/.test(l)) {
        const buf = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
        i++; out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue;
      }
      const h = /^(#{1,4})\s+(.*)$/.exec(l);
      if (h) { const n = h[1].length, t = inline(h[2]); out.push('<h' + n + ' id="' + esc(slug(t)) + '">' + t + '</h' + n + '>'); i++; continue; }
      if (/^\s*$/.test(l)) { i++; continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { i++; continue; }   // a line between sections: the headings already draw one
      if (/^>/.test(l)) {
        const buf = [];
        while (i < lines.length && /^>/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
        out.push('<blockquote>' + render(buf.join('\n')) + '</blockquote>'); continue;
      }
      if (/^\|/.test(l)) {
        const rows = [];
        while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
        const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
        const body = rows.filter((r, k) => !(k === 1 && /^\|[\s:|-]+\|?$/.test(r)));
        out.push('<div class="tbl"><table><thead><tr>' + cells(body[0]).map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>' +
          body.slice(1).map(r => '<tr>' + cells(r).map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
        continue;
      }
      if (isList(l)) {
        // A list, nested by indent. Lines indented under an item without a marker join that item.
        const stack = [];
        const close = () => { const t = stack.pop(); out.push('</li></' + t.tag + '>'); };
        while (i < lines.length && (isList(lines[i]) || (/^\s+\S/.test(lines[i]) && stack.length))) {
          const m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i]);
          if (!m) { out.push(' ' + inline(lines[i].trim())); i++; continue; }
          const ind = m[1].length, tag = /\d/.test(m[2]) ? 'ol' : 'ul';
          while (stack.length && ind < stack[stack.length - 1].ind) close();
          const top = stack[stack.length - 1];
          if (!top || ind > top.ind) { stack.push({ ind, tag }); out.push('<' + tag + (tag === 'ol' && m[2] !== '1.' ? ' start="' + parseInt(m[2], 10) + '"' : '') + '><li>'); }
          else out.push('</li><li>');
          out.push(inline(m[3])); i++;
          while (i < lines.length && /^\s*$/.test(lines[i]) && i + 1 < lines.length && (isList(lines[i + 1]) && /^\s/.test(lines[i + 1]))) i++;
        }
        while (stack.length) close();
        continue;
      }
      const buf = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,4}\s|```|>|\|)/.test(lines[i]) && !isList(lines[i])) buf.push(lines[i++].trim());
      out.push('<p>' + inline(buf.join(' ')) + '</p>');
    }
    return out.join('\n');
  }

  fetch(DOCS[doc]).then(r => r.text()).then(md => {
    const main = document.getElementById('doc');
    // Our own text, escaped above; parsed without running anything (same rule as other pages).
    const parsed = new DOMParser().parseFromString('<div>' + render(md) + '</div>', 'text/html').body.firstChild;
    main.replaceChildren(...parsed.childNodes);
    const h1 = main.querySelector('h1');
    if (h1) document.title = 'PageProof: ' + h1.textContent;
    // On this page: every section, always in view, with the one you are reading marked.
    const heads = [...main.querySelectorAll('h2[id]')], toc = document.getElementById('toc');
    if (heads.length > 2) {
      const t = document.createElement('b'); t.textContent = 'On this page';
      const links = heads.map(h => { const a = document.createElement('a'); a.href = '#' + h.id; a.textContent = h.textContent; return a; });
      toc.replaceChildren(t, ...links); toc.hidden = false;
      const mark = () => {
        const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
        let k = heads.findLastIndex(h => h.getBoundingClientRect().top < 120); if (end) k = heads.length - 1;
        links.forEach((a, i) => { const on = i === Math.max(0, k); if (on && !a.classList.contains('on')) toc.scrollTop = a.offsetTop - toc.clientHeight / 2; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      };
      addEventListener('scroll', mark, { passive: true }); mark();
    }
    if (location.hash) { const t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) t.scrollIntoView(); }
  }).catch(() => { document.getElementById('doc').textContent = 'This help page could not be opened.'; });
})();
