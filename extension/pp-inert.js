// Outside web pages are only ever READ here (their pictures, titles, links): never shown, never
// run. Even so, Chrome checks every onclick= / onerror= style attribute against PageProof's
// safety rules the moment a page is turned into a document (DOMParser), and logs
// "Executing inline event handler violates Content Security Policy" on the extensions page for
// each one, although nothing runs. So before parsing, every on...= attribute inside a tag is
// renamed (data-pp-on...), also the ones written without a space before them
// (src="x"onerror=..., <img/onerror=...>, <img onerror>).
// 4.147.5: tags are now read the way the browser reads them (a quote only starts a value right
// after "="), so an unquoted value with an apostrophe in it (alt=Ben's onclick=...) can no longer
// hide the attributes after it. Comments and the inside of <script>/<style>/<textarea>/<title>
// are left alone, like all text between tags and every attribute value.
// rename: optional, gets 'on' as written (on / On / ON / oN) and returns the new start
// (archive.js uses it to put the page back exactly afterwards).
(function () {
  const RAW = /^(script|style|textarea|title|xmp|iframe|noembed|noframes|plaintext)$/i;
  const WS = /[\t\n\f\r \/]/;
  globalThis.ppInertHtml = function (html, rename) {
    const to = typeof rename === 'function' ? rename : () => 'data-pp-on';
    const s = String(html == null ? '' : html), n = s.length;
    let out = '', i = 0, last = 0;
    while (i < n) {
      const lt = s.indexOf('<', i);
      if (lt < 0) break;
      if (s.startsWith('<!--', lt)) { const e = s.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; continue; }
      if (!/[a-zA-Z]/.test(s[lt + 1] || '')) { i = lt + 1; continue; }
      // the tag name
      let j = lt + 1;
      while (j < n && !WS.test(s[j]) && s[j] !== '>') j++;
      const tag = s.slice(lt + 1, j);
      // the attributes
      while (j < n && s[j] !== '>') {
        if (WS.test(s[j])) { j++; continue; }
        const a = j;
        if (s[j] === '=') j++; // a stray "=" starts a name in the browser too
        while (j < n && !WS.test(s[j]) && s[j] !== '>' && s[j] !== '=') j++;
        if (/^on[a-z]/i.test(s.slice(a, a + 3))) { out += s.slice(last, a) + to(s.slice(a, a + 2)); last = a + 2; }
        let k = j; while (k < n && /[\t\n\f\r ]/.test(s[k])) k++;
        if (s[k] !== '=') continue;
        k++; while (k < n && /[\t\n\f\r ]/.test(s[k])) k++;
        if (s[k] === '"' || s[k] === "'") { const e = s.indexOf(s[k], k + 1); j = e < 0 ? n : e + 1; }
        else { j = k; while (j < n && !/[\t\n\f\r >]/.test(s[j])) j++; }
      }
      i = j + 1;
      if (RAW.test(tag)) { const e = s.toLowerCase().indexOf('</' + tag.toLowerCase(), i); i = e < 0 ? n : e; }
    }
    return out + s.slice(last);
  };
})();
