// Builds public/data/adhiveshan-quiz.json (Gujarati only) from the hand-written questions in
// scripts/content/adhiveshan.jsonl (see check-adhiveshan-quiz.mjs for the line format).
//   { epic: { name, parts: [{ id, name, count }] }, quizzes: [{ id, kind: 'prasang', section, ... }] }
// Quizzes are grouped by the 8 prasang categories and cut into sets of at most 25 questions.
// Question ids are `adh-<prasang>-<k>`; option order is shuffled with a seed per id, so the
// output stays identical for unchanged input.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readQuestions } from './check-adhiveshan-quiz.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = JSON.parse(fs.readFileSync(path.join(root, 'public', 'data', 'adhiveshan.json'), 'utf8'));
const MAX = 25;

const rng = (seed) => {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const byN = new Map(src.prasangs.map((p) => [p.n, p]));
const perPrasang = new Map();
const questions = readQuestions().map((x) => {
  const k = (perPrasang.get(x.n) || 0) + 1;
  perPrasang.set(x.n, k);
  const p = byN.get(x.n);
  if (!p) throw new Error(`prasang ${x.n} not found`);
  const id = `adh-${x.n}-${k}`;
  const r = rng(id);
  const order = x.o.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    id,
    type: 'prasang',
    n: x.n,
    question: x.q,
    options: order.map((i) => x.o[i]),
    answer: order.indexOf(0),
    ref: String(x.n),
    title: p.title,
    link: `#/adhiveshan/${x.n}`,
    evidence: x.e,
  };
});

const parts = [];
const quizzes = [];
src.categories.forEach((cat, ci) => {
  const sec = `adh-c${ci + 1}`;
  const nos = new Set(cat.nos);
  const qs = questions.filter((q) => nos.has(q.n));
  if (!qs.length) return;
  parts.push({ id: sec, name: cat.name, count: qs.length });
  const sets = Math.ceil(qs.length / MAX);
  const size = Math.ceil(qs.length / sets);
  for (let s = 0; s < sets; s++) {
    quizzes.push({
      id: `${sec}-${s + 1}`,
      kind: 'prasang',
      section: sec,
      title: `${cat.name} — ક્વિઝ ${s + 1}`,
      covers: [],
      questions: qs.slice(s * size, (s + 1) * size),
    });
  }
});

const missing = src.prasangs.filter((p) => !perPrasang.has(p.n)).map((p) => p.n);
if (missing.length) throw new Error(`no questions for prasang: ${missing.join(', ')}`);

const out = { epic: { name: 'અધિવેશન પ્રસંગ', parts }, quizzes };
fs.writeFileSync(path.join(root, 'public', 'data', 'adhiveshan-quiz.json'), JSON.stringify(out));
console.log(`${questions.length} questions in ${quizzes.length} quizzes over ${parts.length} categories`);
