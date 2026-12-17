// Folds dist-demo into ONE self-contained demo.html (JS + CSS inlined) so staff can open or publish it as a single file.
import fs from 'node:fs';
import path from 'node:path';
const dir = 'dist-demo';
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const read = (p) => fs.readFileSync(path.join(dir, p.replace(/^\.?\//, '')), 'utf8');
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, h) => `<style>${read(h)}</style>`);
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, s) => {
  const js = read(s).replace(/<\/script/gi, '<\\/script').replace(/\uFFFD/g, '\\uFFFD');
  return `<script type="module">${js}</script>`;
});
fs.writeFileSync('demo.html', html);
console.log('demo.html', (html.length / 1024).toFixed(0) + ' KB');
