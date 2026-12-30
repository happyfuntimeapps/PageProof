// Code sanity check (2026-12-10, Ben's pick 16): catches typing mistakes that only show when a
// rarely used part of PageProof runs: a misspelled or missing name, a key written twice, code that
// can never run, a typeof compared with a misspelled type. Runs on GitHub with every change.
//   npm install --no-save eslint@9 globals   then   node tools/code-check.js
// PageProof's files share their top-level names (each page loads several files), so every file's
// top-level names count as known everywhere. The ready-made libraries in extension/lib are skipped.
const fs = require('fs'), path = require('path');
const { Linter } = require('eslint');
const globals = require('globals');
const ROOT = path.resolve(__dirname, '../extension');
const files = [];
(function walk(d) {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n), rel = path.relative(ROOT, p).split(path.sep).join('/');
    if (fs.statSync(p).isDirectory()) { if (!/^(lib|help|icons|fonts)$/.test(n)) walk(p); continue; }
    if (/\.js$/.test(n) && !/\.min\.js$/.test(n)) files.push([rel, fs.readFileSync(p, 'utf8')]);
  }
})(ROOT);
// Every file's top-level names, and names put on globalThis / self / window.
const shared = {};
for (const [, src] of files) {
  for (const m of src.matchAll(/^(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/gm)) shared[m[1]] = 'writable';
  for (const m of src.matchAll(/^(?:const|let|var)\s+\{([^}]*)\}\s*=/gm)) for (const n of m[1].split(',')) { const k = n.split(':').pop().trim().split('=')[0].trim(); if (/^[A-Za-z_$][\w$]*$/.test(k)) shared[k] = 'writable'; }
  // const A = 1, B = 2, C = 3 on one top-level line
  for (const line of src.match(/^(?:const|let|var)\s+[^\n]*/gm) || []) for (const m of line.matchAll(/(?:^(?:const|let|var)\s+|,\s*)([A-Za-z_$][\w$]*)\s*=(?!=)/g)) shared[m[1]] = 'writable';
  for (const m of src.matchAll(/(?:globalThis|self|window)\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)) shared[m[1]] = 'writable';
}
// Libraries the pages load from extension/lib, and names the browser gives extensions.
for (const n of ['PDFLib', 'pdfjsLib', 'docx', 'JSZip', 'pako', 'UTIF', 'GIFEncoder', 'quantize', 'applyPalette', 'libheif', 'MsgReader', 'LibarchiveModule', 'browser', 'chrome', 'importScripts', 'WorkerGlobalScope', 'XLSX', 'GIFENC', 'module',
  // WebGPU (the photo checker on the graphics card) and a helper some pages have and others check for with typeof
  'GPUBufferUsage', 'GPUTextureUsage', 'GPUMapMode', 'GPUShaderStage', 'lazyThumbsIn']) shared[n] = 'readonly';
const config = [{
  linterOptions: { reportUnusedDisableDirectives: 'off' },
  languageOptions: {
    ecmaVersion: 2023, sourceType: 'script',
    globals: { ...globals.browser, ...globals.worker, ...globals.serviceworker, ...globals.webextensions, ...shared },
  },
  rules: {
    'no-undef': 'error', 'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-duplicate-case': 'error', 'no-unreachable': 'error',
    'valid-typeof': 'error', 'no-const-assign': 'error', 'no-func-assign': 'error', 'no-self-assign': 'error', 'no-dupe-else-if': 'error',
    'no-unsafe-negation': 'error', 'no-unsafe-finally': 'error', 'no-obj-calls': 'error', 'no-import-assign': 'error', 'use-isnan': 'error',
    'no-compare-neg-zero': 'error', 'for-direction': 'error', 'getter-return': 'error', 'no-global-assign': 'error',
  },
}];
const linter = new Linter({ configType: 'flat' });
let bad = 0;
for (const [rel, src] of files) {
  const msgs = linter.verify(src, config, { filename: rel });
  for (const m of msgs) { bad++; console.log(`::error file=extension/${rel},line=${m.line}::${m.ruleId || 'parse'}: ${m.message}`); console.log(`extension/${rel}:${m.line}:${m.column}  ${m.ruleId || 'parse'}  ${m.message}`); }
}
// A button's name (ACTS) written in two of the app's files: the later file silently takes over the
// button of the other page (2026-12-30: the new Credit search page broke the client folder picker).
// The three below are replaced on purpose by the newer Clients page.
const ON_PURPOSE = new Set(['cphotos', 'phclient', 'phstopshow']), appPage = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8'), acts = new Map();
for (const [, f] of appPage.matchAll(/<script src="([^"]+)"/g)) {
  const src = (files.find(([rel]) => rel === f) || [])[1] || '';
  const names = [...src.matchAll(/^Object\.assign\(ACTS, \{\n([\s\S]*?)^\}\);/gm)].flatMap(b => [...b[1].matchAll(/^ {2}(?:async )?(\w+)(?: ?:|\()/gm)].map(m => m[1]));
  for (const n of new Set(names)) { if (acts.has(n) && !ON_PURPOSE.has(n)) { bad++; console.log(`::error file=extension/${f}::The button name ${n} is already used in ${acts.get(n)}`); } acts.set(n, f); }
}
console.log(bad ? `\n${bad} problem(s) in ${files.length} files.` : `Code sanity check passed: ${files.length} files, no misspelled or missing names.`);
process.exit(bad ? 1 : 0);
