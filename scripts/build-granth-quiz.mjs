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


// ---- Cloze: wrong words are real words of the books that fit the same slot.
// Each word gets a context vector (PPMI of the words within 4 places of it, over all three books),
// so a wrong word is one used in the same kind of sentence (e.g. ભગવાનની / સત્પુરુષની / દિવ્યભાવની),
// has the same ending (so grammar gives nothing away) and is common enough to be a real word.
let VEC = null;
const SUF = new Map();
const GFREQ = new Map();
function buildContext(texts) {
  const co = new Map();
  const tot = new Map();
  let N = 0;
  for (const t of texts) for (const sent of t.split(/(?<=[.?!।])\s+/)) {
    const w = words(sent);
    for (const x of w) GFREQ.set(x, (GFREQ.get(x) || 0) + 1);
    w.forEach((x, i) => {
      for (let j = Math.max(0, i - 4); j <= Math.min(w.length - 1, i + 4); j++) {
        if (j === i) continue;
        if (!co.has(x)) co.set(x, new Map());
        const m = co.get(x);
        m.set(w[j], (m.get(w[j]) || 0) + 1);
        tot.set(x, (tot.get(x) || 0) + 1);
        N++;
      }
    });
  }
  VEC = new Map();
  for (const [x, m] of co) {
    if (GFREQ.get(x) < 3) continue;
    const v = new Map();
    let n2 = 0;
    for (const [c, k] of m) {
      if (GFREQ.get(c) < 3) continue;
      const p = Math.log((k * N) / (tot.get(x) * tot.get(c)));
      if (p > 0) { v.set(c, p); n2 += p * p; }
    }
    if (v.size) VEC.set(x, { v, n: Math.sqrt(n2) });
  }
  for (const x of VEC.keys()) {
    const k = x.slice(-2);
    if (!SUF.has(k)) SUF.set(k, []);
    SUF.get(k).push(x);
  }
}
const cosine = (a, b) => {
  const A = VEC.get(a), B = VEC.get(b);
  if (!A || !B) return 0;
  const [s, l] = A.v.size < B.v.size ? [A, B] : [B, A];
  let d = 0;
  for (const [c, p] of s.v) if (l.v.has(c)) d += p * l.v.get(c);
  return d / (A.n * B.n || 1);
};
// 3 wrong words for "core" inside a passage with word set "pass"; null when fewer than 3 good ones
function wrongWords(core, pass, r) {
  if (!VEC.has(core)) return null;
  const base = (SUF.get(core.slice(-2)) || []).filter(
    (w) => w !== core && !pass.has(w) && GFREQ.get(w) <= 60 && w.length >= 4 && Math.abs(w.length - core.length) <= 3 && !w.includes(core) && !core.includes(w)
  );
  // same 3-letter ending first (same grammar), 2 letters only when that gives too few
  for (const [n, min] of [[3, 0.04], [2, 0.08]]) {
    const cands = base.filter((w) => w.slice(-n) === core.slice(-n));
    const top = cands.map((w) => [w, cosine(core, w)]).filter((x) => x[1] > min).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 7);
    if (top.length >= 3) return shuffled(top.map((x) => x[0]), r).slice(0, 3);
  }
  return null;
}
// Up to "count" cloze questions from one passage (sentence window shown, not the whole passage)
function clozes(part, tag, name, ref, evidence, text, k, count, label) {
  const sents = text.split(/(?<=[.?!।])\s+/).filter(Boolean);
  const inPass = new Map();
  for (const w of words(text)) inPass.set(w, (inPass.get(w) || 0) + 1);
  const pass = new Set(inPass.keys());
  const cand = [];
  sents.forEach((st, si) => st.split(/(\s+)/).forEach((tk, ti) => {
    const core = tk.replace(PUNCT, '');
    if (core.length >= 5 && inPass.get(core) === 1 && GFREQ.get(core) <= 60 && VEC.has(core) && !/^\s+$/.test(tk) && core === tk.replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}]+$/gu, '')) cand.push([si, ti]);
  }));
  const chosen = [];
  for (const [si, ti] of shuffled(cand, rng(`gr-${part}-${tag}-${k}`))) {
    if (chosen.some(([a, b]) => a === si && Math.abs(b - ti) <= 8)) continue;
    const toks = sents[si].split(/(\s+)/);
    const core = toks[ti].replace(PUNCT, '');
    const wrong = wrongWords(core, pass, rng(`gr-${part}-${tag}-${k}-${si}-${ti}`));
    if (!wrong) continue;
    chosen.push([si, ti, core, wrong]);
    if (chosen.length === count) break;
  }
  chosen.sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([si, ti, core, wrong], n) => {
    const id = `gr-${part}-${tag}-${k}-${n + 1}`;
    const r = rng(id);
    const toks = sents[si].split(/(\s+)/);
    toks[ti] = toks[ti].replace(core, '_____');
    let shown = [...(si > 0 ? [sents[si - 1]] : []), toks.join('')];
    if (words(shown.join(' ')).length < 12 && si + 1 < sents.length) shown.push(sents[si + 1]);
    const options = shuffled([core, ...wrong], r);
    add(part, id, `${label}: “${shown.join(' ')}”`, { options, answer: options.indexOf(core) }, ref, name, evidence);
  });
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
    // F: complete the meaning (wrong words are look-alikes from the books)
    clozes(part, 'f', name, ref, x.shlok, x.meaning, x.no, 2, `${name}ના શ્લોક ${gu(x.no)}ના ભાવાર્થનું વાક્ય પૂર્ણ કરો`);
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
  const sentences = items.map((x) => x.text.split(/(?<=[.?!।])\s+/).filter(Boolean));
  const allSent = items.flatMap((x, i) => sentences[i].map((s) => ({ s, i })));
  const sentTri = allSent.map((x) => trigrams(x.s));

  items.forEach((x, k) => {
    const part2 = x.ref.split('—')[1]?.trim() || '';
    const ref = `${name}${part2 ? ` — ${part2}` : ''}`;
    // C: complete the sentence (up to 3 per passage)
    clozes(part, 'c', name, ref, x.text, x.text, k + 1, 3, `${name}નું આ વાક્ય પૂર્ણ કરો`);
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
buildContext([...yg.map((r) => r[1].replace(/\s*\n\s*/g, ' ')), ...sp.map((r) => CLEAN.sp(r[2])), ...sd.map((r) => CLEAN.sd(r[2]))]);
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
