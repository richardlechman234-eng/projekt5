/* =====================================================================
   Prepnutie webu z NÁVRHU do OSTRÉHO režimu (po kúpe webu).
   Spustenie v priečinku webu:   node nastroje/ostry-rezim.mjs
   Spätne do návrhu:             node nastroje/ostry-rezim.mjs --navrh

   Čo robí:
   1. v data.js nastaví draft: false (zmizne pruh „Návrh webstránky“),
   2. z verejných stránok odstráni <meta name="robots" content="noindex, nofollow">,
      aby ich Google mohol indexovať.
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const back = process.argv.includes('--navrh');
const PUBLIC = ['index.html', 'ochrana-osobnych-udajov.html', 'cookies.html', '404.html'];
const META = '  <meta name="robots" content="noindex, nofollow">\n';

// 1) data.js
const dataPath = path.join(root, 'data.js');
let data = fs.readFileSync(dataPath, 'utf8');
data = data.replace(/draft:\s*(true|false)/, `draft: ${back ? 'true' : 'false'}`);
fs.writeFileSync(dataPath, data);
console.log(`data.js: draft = ${back}`);

// 2) noindex na verejných stránkach
for (const f of PUBLIC) {
  const p = path.join(root, f);
  let html = fs.readFileSync(p, 'utf8');
  const has = html.includes('content="noindex, nofollow"');
  if (!back && has) {
    html = html.replace(/[ \t]*<!-- NÁVRH:[^\n]*-->\r?\n/, '').replace(/[ \t]*<meta name="robots" content="noindex, nofollow">\r?\n/, '');
    console.log(`${f}: noindex odstránený`);
  } else if (back && !has) {
    const eol = html.includes('\r\n') ? '\r\n' : '\n';   // zachovať konce riadkov súboru
    html = html.replace(/(<meta name="viewport"[^\n]*\n)/, `$1${META.replace('\n', eol)}`);
    console.log(`${f}: noindex pridaný`);
  } else {
    console.log(`${f}: bez zmeny`);
  }
  fs.writeFileSync(p, html);
}
// 3) _headers (Netlify): X-Robots-Tag noindex
const hp = path.join(root, '_headers');
if (fs.existsSync(hp)) {
  let hd = fs.readFileSync(hp, 'utf8');
  const has = /X-Robots-Tag: noindex/.test(hd);
  if (!back && has) { hd = hd.replace(/[ \t]*X-Robots-Tag: noindex, nofollow\r?\n/, ''); console.log('_headers: X-Robots-Tag odstránený'); }
  else if (back && !has) { hd = hd.replace(/(frame-ancestors 'none'\r?\n)/, '$1  X-Robots-Tag: noindex, nofollow\n'); console.log('_headers: X-Robots-Tag pridaný'); }
  fs.writeFileSync(hp, hd);
}
console.log('\nHotovo. Nezabudnite zvýšiť ?v= v HTML (README → Cache) a nahrať zmeny.');
