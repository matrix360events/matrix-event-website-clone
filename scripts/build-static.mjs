// Vercel build: copy the website from web/ to public/ unchanged.
// (scripts/build.mjs is the separate ChatGPT Sites / Cloudflare Worker build and is left as it was.)
import fs from 'node:fs';
import path from 'node:path';

const source = 'web';
const output = 'public';
fs.rmSync(output, { recursive: true, force: true });
fs.cpSync(source, output, { recursive: true });

let files = 0, bytes = 0;
(function count(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count(full);
    else { files++; bytes += fs.statSync(full).size; }
  }
})(output);

if (!fs.existsSync(path.join(output, 'index.html'))) throw new Error('public/index.html is missing after the copy');
console.log(`Copied ${files} website files (${(bytes / 1048576).toFixed(1)} MB) from ${source}/ to ${output}/`);
