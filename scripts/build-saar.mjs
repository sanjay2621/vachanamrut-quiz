// Builds public/data/saar.json (વચનામૃત સાર section) from the hand-written scripts/saar.json:
//   { "<vachno>": [[subject, answer], …] }
// Each subject is a sabha question in short (or, where Shriji Maharaj speaks without being asked,
// a main point of the talk), written by reading the full text; the answer is at most MAX_WORDS words.
// The build throws on an unknown vachno, an empty entry or an answer longer than MAX_WORDS words;
// it lists Vachanamrut that have no entry yet (--strict throws on them).
// Run: npm run build-saar
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_VACHNOS } from './vachnos.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const MAX_WORDS = 6;
const src = JSON.parse(fs.readFileSync(path.join(here, 'saar.json'), 'utf8'));
const valid = new Set(ALL_VACHNOS);
const out = {};
const errors = [];
for (const no of ALL_VACHNOS) {
  const list = src[no];
  if (!list) continue;
  if (!Array.isArray(list) || !list.length) errors.push(`${no}: empty`);
  for (const item of list) {
    const [s, a] = item;
    if (!s || !a || item.length !== 2) errors.push(`${no}: bad item ${JSON.stringify(item)}`);
    else if (a.trim().split(/\s+/).length > MAX_WORDS) errors.push(`${no}: answer over ${MAX_WORDS} words: ${a}`);
  }
  out[no] = list.map(([s, a]) => [s.trim(), a.trim()]);
}
for (const k of Object.keys(src)) if (!valid.has(Number(k))) errors.push(`unknown vachno ${k}`);
if (errors.length) throw new Error(`saar.json:\n${errors.join('\n')}`);

const missing = ALL_VACHNOS.filter((no) => !out[no]);
if (missing.length) {
  const msg = `${missing.length} Vachanamrut without an entry: ${missing.slice(0, 20).join(', ')}${missing.length > 20 ? ' …' : ''}`;
  if (process.argv.includes('--strict')) throw new Error(msg);
  console.warn(msg);
}
fs.writeFileSync(path.join(here, '..', 'public', 'data', 'saar.json'), JSON.stringify(out));
const n = Object.values(out).reduce((s, l) => s + l.length, 0);
console.log(`saar.json: ${n} points in ${Object.keys(out).length} Vachanamrut`);
