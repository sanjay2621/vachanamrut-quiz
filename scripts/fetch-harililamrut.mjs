// Downloads the verses of every Harililamrut vishram from anirdesh.com into
// scripts/.cache/harililamrut/<kalash>-<vishram>.json (gitignored): [{ no, lines: [..] }, ...],
// one entry per numbered verse (a verse is the lines up to its hla-verse-number).
// Already-cached files are skipped. Run: node scripts/fetch-harililamrut.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(here, '.cache', 'harililamrut');
fs.mkdirSync(CACHE, { recursive: true });

// vishrams per kalash (કળશ ૧-૧૦), from the site's kalash list
export const VISHRAMS = [20, 18, 27, 31, 28, 29, 83, 63, 13, 20];

const clean = (s) =>
  s
    .replace(/<sup[\s\S]*?<\/sup>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&emsp;|&ensp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

function parse(html) {
  const verses = [];
  let lines = [];
  const re = /<p class="line hla-verse">([\s\S]*?)<\/p>/g;
  for (const m of html.matchAll(re)) {
    const body = m[1];
    const t = body.match(/<span class="hla-verse-text">([\s\S]*?)<\/span>(?=\s*(?:<span class="hla-verse-number"|$))/);
    const text = clean(t ? t[1] : body);
    if (text) lines.push(text);
    const n = body.match(/<span class="hla-verse-number">([^<]*)<\/span>/);
    if (n) {
      verses.push({ no: clean(n[1]), lines });
      lines = [];
    }
  }
  if (lines.length) verses.push({ no: '', lines });
  return verses;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (let k = 1; k <= VISHRAMS.length; k++) {
    for (let v = 1; v <= VISHRAMS[k - 1]; v++) {
      const file = path.join(CACHE, `${k}-${v}.json`);
      if (fs.existsSync(file)) continue;
      const url = `https://www.anirdesh.com/harililamrut/index.php?kalash=${k}&vishram=${v}`;
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (vachanamrut-quiz build script)' } });
      if (!res.ok) throw new Error(`${k}/${v}: HTTP ${res.status}`);
      const verses = parse(await res.text());
      if (!verses.length) throw new Error(`${k}/${v}: no verses found`);
      fs.writeFileSync(file, JSON.stringify(verses));
      console.log(`${k}/${v}: ${verses.length} verses`);
      await new Promise((r) => setTimeout(r, 600));
    }
  }
}
