// Validates scripts/content/adhiveshan.jsonl against public/data/adhiveshan.json:
// 4 distinct options (options[0] is correct) and `e` (evidence) copied word for word from prasang n.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const readQuestions = () =>
  fs
    .readFileSync(path.join(here, 'content', 'adhiveshan.jsonl'), 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l, i) => {
      try {
        return JSON.parse(l);
      } catch (e) {
        throw new Error(`line ${i + 1}: bad JSON`);
      }
    });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'data', 'adhiveshan.json'), 'utf8'));
  const text = Object.fromEntries(src.prasangs.map((p) => [p.n, p.paras.join('\n')]));
  let bad = 0;
  const per = {};
  readQuestions().forEach((q, i) => {
    const err = (m) => {
      bad++;
      console.log(`#${i + 1} (prasang ${q.n}) ${m}: ${q.q.slice(0, 50)}`);
    };
    per[q.n] = (per[q.n] || 0) + 1;
    if (!text[q.n]) return err('no such prasang');
    if (!Array.isArray(q.o) || q.o.length !== 4 || new Set(q.o).size !== 4) err('options must be 4 distinct');
    if (!q.e || !text[q.n].includes(q.e)) err('evidence not found in text');
  });
  console.log(`${Object.values(per).reduce((a, b) => a + b, 0)} questions over ${Object.keys(per).length} prasangs, ${bad} problems`);
}
