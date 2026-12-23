// Builds public/data/granth-quiz.json (Gujarati only): quizzes about Yogi Gita, Shikshapatri and
// Satsang Diksha, generated from public/data/refs/{yogigita,shikshapatri,diksha}.json (run
// `npm run build-refs` first). Every question, answer and wrong option is copied from those
// texts; nothing is written by hand or by an AI.
//   { epic: { name, parts: [{ id, name, count }] }, quizzes: [{ id, kind: 'granth', section, ... }] }
//
// Wrong options are the hardest part: they are chosen at random (seeded) from the 10 passages most
// like the right one (shared words, or shared letter triples), so they look as plausible as
// the answer and cannot be ruled out by length or topic. Output is identical for identical input.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const refs = (n) => JSON.parse(fs.readFileSync(path.join(root, 'public', 'data', 'refs', `${n}.json`), 'utf8'));
const MAX = 25;
const gu = (n) => String(n).replace(/\d/g, (d) => '૦૧૨૩૪૫૬૭૮૯'[d]);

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
const shuffled = (arr, r) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ---- text helpers
const PUNCT = /[.,;:!?()\[\]{}"'“”‘’–—\-।॥/…]/g;
const words = (s) => s.replace(PUNCT, ' ').split(/\s+/).filter(Boolean);
const trigrams = (s) => {
  const t = s.replace(/[\s.,;:!?()“”‘’"'–—\-।॥]/g, '');
  const out = new Set();
  for (let i = 0; i + 3 <= t.length; i++) out.add(t.slice(i, i + 3));
  return out;
};
const jaccard = (a, b) => {
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n || 1);
};

// Items most like item i (indexes, best first), by idf-weighted shared words or by letter triples
function neighbours(texts, mode) {
  if (mode === 'tri') {
    const sets = texts.map(trigrams);
    return texts.map((_, i) =>
      texts
        .map((_, j) => [j, j === i ? -1 : jaccard(sets[i], sets[j])])
        .sort((x, y) => y[1] - x[1])
        .map((x) => x[0])
        .filter((j) => j !== i)
    );
  }
  const toks = texts.map((t) => new Set(words(t).filter((w) => w.length > 2)));
  const df = new Map();
  for (const s of toks) for (const w of s) df.set(w, (df.get(w) || 0) + 1);
  const idf = (w) => Math.log(texts.length / (df.get(w) || 1));
  const norm = toks.map((s) => Math.sqrt([...s].reduce((a, w) => a + idf(w) ** 2, 0)) || 1);
  return texts.map((_, i) =>
    texts
      .map((_, j) => {
        if (j === i) return [j, -1];
        let dot = 0;
        for (const w of toks[i]) if (toks[j].has(w)) dot += idf(w) ** 2;
        return [j, dot / (norm[i] * norm[j])];
      })
      .sort((x, y) => y[1] - x[1])
      .map((x) => x[0])
      .filter((j) => j !== i)
  );
}

// Right option plus 3 wrong ones drawn at random from the like items; null when not enough
function pick(i, like, text, r) {
  const right = text(i);
  const seen = new Set([right]);
  const pool = [];
  for (const j of like[i]) {
    const s = text(j);
    if (seen.has(s)) continue;
    seen.add(s);
    pool.push(s);
    if (pool.length === 10) break;
  }
  if (pool.length < 3) return null;
  const options = shuffled([right, ...shuffled(pool, r).slice(0, 3)], r);
  return { options, answer: options.indexOf(right) };
}

const questions = []; // { part, id, question, options, answer, ref, title, evidence }
const add = (part, id, q, opt, ref, title, evidence) => {
  if (!opt) return;
  questions.push({ part, id, type: 'granth', question: q, options: opt.options, answer: opt.answer, ref, title, evidence });
};

// ---- Shikshapatri and Satsang Diksha: [ref, shlok, meaning]
function shlokBook(part, name, rows, cleanMeaning, cleanShlok) {
  const items = rows.map(([ref, shlok, meaning], i) => {
    const no = Number(ref.match(/(\d+)|([૦-૯]+)/)?.[0].replace(/[૦-૯]/g, (d) => '૦૧૨૩૪૫૬૭૮૯'.indexOf(d)));
    if (!no) throw new Error(`${name}: number of "${ref}"`);
    const lines = cleanShlok(shlok).split('\n').map((x) => x.trim()).filter(Boolean);
    return { no, i, lines, shlok: lines.join(' / '), meaning: cleanMeaning(meaning) };
  });
  const byMeaning = neighbours(items.map((x) => x.meaning), 'words');
  const bySecond = neighbours(items.map((x) => x.lines.slice(Math.floor(x.lines.length / 2)).join(' ')), 'tri');
  const half = (x) => Math.floor(x.lines.length / 2);
  items.forEach((x, k) => {
    const id = (t) => `gr-${part}-${t}-${x.no}`;
    const ref = `${name} ${gu(x.no)}`;
    // A: meaning -> shlok number
    add(part, id('a'), `નીચેનો ભાવાર્થ ${name}ના કયા શ્લોકનો છે? “${x.meaning}”`,
      pick(k, byMeaning, (j) => `શ્લોક ${gu(items[j].no)}`, rng(id('a'))), ref, name, x.shlok);
    // B: shlok -> meaning
    add(part, id('b'), `${name}નો આ શ્લોક: “${x.shlok}” — તેનો ભાવાર્થ કયો?`,
      pick(k, byMeaning, (j) => items[j].meaning, rng(id('b'))), ref, name, x.shlok);
    // C: meaning -> shlok text
    add(part, id('c'), `${name}નો કયો શ્લોક આ ભાવાર્થ ધરાવે છે? “${x.meaning}”`,
      pick(k, byMeaning, (j) => items[j].shlok, rng(id('c'))), ref, name, x.shlok);
    // D: first half of the shlok -> its second half
    if (x.lines.length > 1) {
      const sec = (j) => items[j].lines.slice(half(items[j])).join(' / ');
      add(part, id('d'), `${name}ના આ શ્લોકની શરૂઆત: “${x.lines.slice(0, half(x)).join(' / ')}” — તેની આગળની પંક્તિ કઈ?`,
        pick(k, bySecond, sec, rng(id('d'))), ref, name, x.shlok);
    }
    // E: shlok number -> meaning
    add(part, id('e'), `${name}ના ${gu(x.no)} મા શ્લોકનો ભાવાર્થ કયો?`,
      pick(k, byMeaning, (j) => items[j].meaning, rng(id('e'))), ref, name, x.shlok);
  });
}

const CLEAN = {
  // intro in brackets before the meaning and the "(શિક્ષાપત્રી: N)" footer are left out
  sp: (m) =>
    m
      .replace(/\n?\(શિક્ષાપત્રી:\s*\d+\)\s*$/, '')
      .replace(/^\([^)]*\)\s*/, '')
      .replace(/\s*\n\s*/g, ' ')
      .trim(),
  sd: (m) => m.replace(/\s*\([૦-૯ર,\s\-–]+\)\s*$/, '').replace(/\s*\n\s*/g, ' ').trim(),
  // the number printed after the Diksha shlok would give the answer away
  sdShlok: (s) => s.replace(/॥\s*[૦-૯]+\s*॥\s*$/, '॥'),
  same: (s) => s,
};

// ---- Yogi Gita: [ref, passage]
function yogi(part, name, rows) {
  const items = rows.map(([ref, text], i) => ({ i, ref, text: text.replace(/\s*\n\s*/g, ' ').trim() }));
  const freq = new Map();
  const vocab = new Set();
  for (const x of items) for (const w of words(x.text)) {
    freq.set(w, (freq.get(w) || 0) + 1);
    vocab.add(w);
  }
  // Words of the other two books widen the supply of look-alike wrong words
  for (const [, , m] of [...refs('shikshapatri'), ...refs('diksha')]) for (const w of words(m)) vocab.add(w);
  const common = new Set([...freq].sort((a, b) => b[1] - a[1]).slice(0, 40).map((x) => x[0]));
  const vocabList = [...vocab].sort();
  const sentences = items.map((x) => x.text.split(/(?<=[.?!।])\s+/).filter(Boolean));
  const allSent = items.flatMap((x, i) => sentences[i].map((s) => ({ s, i })));
  const sentTri = allSent.map((x) => trigrams(x.s));

  items.forEach((x, k) => {
    const part2 = x.ref.split('—')[1]?.trim() || '';
    const ref = `${name}${part2 ? ` — ${part2}` : ''}`;
    // C: complete the sentence (up to 3 words per passage)
    const toks = x.text.split(/(\s+)/);
    const cand = [];
    const inPassage = new Map();
    for (const w of words(x.text)) inPassage.set(w, (inPassage.get(w) || 0) + 1);
    toks.forEach((tk, ti) => {
      const core = tk.replace(PUNCT, '');
      // a word that appears twice would be given away by its other place
      if (core.length >= 5 && inPassage.get(core) === 1 && !common.has(core) && !/^\s+$/.test(tk) && core === tk.replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}]+$/gu, '')) cand.push(ti);
    });
    const r0 = rng(`gr-${part}-c-${k}`);
    const chosen = [];
    for (const ti of shuffled(cand, r0)) {
      if (chosen.every((c) => Math.abs(c - ti) > 4)) chosen.push(ti);
      if (chosen.length === 3) break;
    }
    chosen.sort((a, b) => a - b).forEach((ti, n) => {
      const id = `gr-${part}-c-${k + 1}-${n + 1}`;
      const r = rng(id);
      const tk = toks[ti];
      const core = tk.replace(PUNCT, '');
      const pass = new Set(words(x.text));
      for (const suffix of [2, 1]) {
        const tail = core.slice(-suffix);
        const pool = vocabList.filter((w) => w !== core && !pass.has(w) && w.endsWith(tail) && Math.abs(w.length - core.length) <= 2 && w.length >= 4);
        if (pool.length < 3) continue;
        const wrong = shuffled(pool, r).slice(0, 3);
        const options = shuffled([core, ...wrong], r);
        const blanked = toks.map((t, i) => (i === ti ? tk.replace(core, '_____') : t)).join('');
        add(part, id, `${name}નું આ વાક્ય પૂર્ણ કરો: “${blanked}”`, { options, answer: options.indexOf(core) }, ref, name, x.text);
        break;
      }
    });
    // N: the sentence that follows
    const ss = sentences[k];
    if (ss.length > 1) {
      const id = `gr-${part}-n-${k + 1}`;
      const r = rng(id);
      const cut = 1 + Math.floor(r() * (ss.length - 1));
      const right = ss[cut];
      const mine = allSent.findIndex((y) => y.i === k && y.s === right);
      const order = sentTri.map((t, j) => [j, allSent[j].i === k ? -1 : jaccard(sentTri[mine], t)]).sort((a, b) => b[1] - a[1]);
      const pool = [];
      const seen = new Set([right]);
      for (const [j] of order) {
        const s = allSent[j].s;
        if (allSent[j].i === k || seen.has(s) || s.length < 20) continue;
        seen.add(s);
        pool.push(s);
        if (pool.length === 10) break;
      }
      if (pool.length >= 3) {
        const options = shuffled([right, ...shuffled(pool, r).slice(0, 3)], r);
        add(part, id, `${name}નું આ વાક્ય: “${ss.slice(0, cut).join(' ')}” — તેની પછીનું વાક્ય કયું?`, { options, answer: options.indexOf(right) }, ref, name, x.text);
      }
    }
  });
}

const sp = refs('shikshapatri');
const sd = refs('diksha');
const yg = refs('yogigita');
shlokBook('sp', 'શિક્ષાપત્રી', sp, CLEAN.sp, CLEAN.same);
shlokBook('sd', 'સત્સંગ દીક્ષા', sd, CLEAN.sd, CLEAN.sdShlok);
yogi('yg', 'યોગી ગીતા', yg);

// ---- checks: ids unique, options distinct, answer in range
const ids = new Set();
for (const q of questions) {
  if (ids.has(q.id)) throw new Error(`duplicate id ${q.id}`);
  ids.add(q.id);
  if (new Set(q.options).size !== 4 || q.options.length !== 4 || q.answer < 0) throw new Error(`bad options ${q.id}`);
}

// ---- quizzes: per book, questions mixed by a seeded shuffle, 25 a quiz
const BOOKS = [
  { part: 'yg', name: 'યોગી ગીતા' },
  { part: 'sp', name: 'શિક્ષાપત્રી' },
  { part: 'sd', name: 'સત્સંગ દીક્ષા' },
];
const parts = [];
const quizzes = [];
for (const b of BOOKS) {
  const qs = shuffled(questions.filter((q) => q.part === b.part), rng(`gr-${b.part}-quizzes`));
  const sec = `gr-${b.part}`;
  parts.push({ id: sec, name: b.name, count: qs.length });
  const sets = Math.ceil(qs.length / MAX);
  const size = Math.ceil(qs.length / sets);
  for (let s = 0; s < sets; s++) {
    quizzes.push({
      id: `${sec}-${s + 1}`,
      kind: 'granth',
      section: sec,
      title: `${b.name} — ક્વિઝ ${gu(s + 1)}`,
      covers: [],
      questions: qs.slice(s * size, (s + 1) * size).map(({ part, ...q }) => q),
    });
  }
}
fs.writeFileSync(path.join(root, 'public', 'data', 'granth-quiz.json'), JSON.stringify({ epic: { name: 'ગ્રંથ ક્વિઝ', parts }, quizzes }));
for (const p of parts) console.log(p.name, p.count, 'questions');
console.log(`${questions.length} questions in ${quizzes.length} quizzes`);
