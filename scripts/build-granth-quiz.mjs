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
// skip(j): items that would also be right (Diksha prints one meaning for several shloks)
function pick(i, like, text, r, skip = () => false) {
  const right = text(i);
  const seen = new Set([right]);
  const pool = [];
  for (const j of like[i]) {
    if (skip(j)) continue;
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


// ---- Concept blanks: one key word of the teaching (ભગવાન, સત્પુરુષ, ભક્તિ, આજ્ઞા, અભાવ...) is
// blanked, and the wrong options are other key words of the same kind with the same ending, e.g.
// "સંજીવની _____ ભક્તિ છે" -> ભગવાનની / સત્પુરુષની / દિવ્યભાવની / નિર્દોષબુદ્ધિની.
// Each inner list is one meaning (synonyms), so two options never mean the same thing.
// m/f/n is the gender: a bare word (no ending) only gets wrong words of the same gender,
// since the verb after it would give the answer away otherwise.
const CONCEPTS = {
  person: [
    ['m', 'ભગવાન', 'મહારાજ', 'પરમાત્મા', 'પુરુષોત્તમ', 'શ્રીહરિ', 'શ્રીકૃષ્ણ'],
    ['m', 'ગુરુ', 'સ્વામી', 'સત્પુરુષ', 'અક્ષરબ્રહ્મ'],
    ['m', 'સંત', 'સાધુ'],
    ['m', 'હરિભક્ત', 'ભક્ત', 'સત્સંગી'],
  ],
  virtue: [
    ['f', 'ભક્તિ'], ['m', 'ધર્મ'], ['n', 'વૈરાગ્ય'], ['n', 'જ્ઞાન'], ['m', 'નિશ્ચય'], ['f', 'નિષ્ઠા'],
    ['m', 'મહિમા'], ['f', 'આજ્ઞા'], ['f', 'ઉપાસના'], ['m', 'દિવ્યભાવ'], ['f', 'નિર્દોષબુદ્ધિ'], ['m', 'સુહૃદભાવ'],
    ['f', 'પ્રીતિ', 'પ્રેમ'], ['f', 'શ્રદ્ધા', 'વિશ્વાસ'], ['m', 'સત્સંગ'], ['m', 'આશ્રય'], ['m', 'નિયમ'],
    ['m', 'સદાચાર'], ['m', 'સંયમ'], ['f', 'સમજણ'], ['f', 'આત્મનિષ્ઠા'], ['f', 'નમ્રતા'], ['f', 'સ્મૃતિ'],
  ],
  practice: [
    ['f', 'સેવા'], ['f', 'પૂજા'], ['n', 'દર્શન'], ['n', 'કીર્તન'], ['f', 'પ્રાર્થના'], ['m', 'ઉપવાસ'], ['n', 'વ્રત'], ['n', 'તપ'],
    ['n', 'દાન'], ['n', 'ધ્યાન'], ['n', 'ભજન'], ['f', 'કથા'],
  ],
  fault: [
    ['m', 'અભાવ'], ['m', 'અવગુણ'], ['m', 'ક્રોધ'], ['m', 'લોભ'], ['f', 'ઈર્ષ્યા'], ['m', 'અહંકાર'],
    ['n', 'દેહાભિમાન'], ['m', 'કુસંગ'], ['f', 'વાસના'], ['m', 'મોહ'],
  ],
};
// a person word next to a name is part of the name (શાસ્ત્રી મહારાજ, ગુણાતીતાનંદ સ્વામી, ભગવાન સ્વામિનારાયણ)
const NAME_NEAR = /(નંદ|^શાસ્ત્રી|^યોગીજી|^ભગતજી|^પ્રમુખ|^મહંત|^શ્રીજી|^ગુણાતીત|^સ્વામિનારાયણ|^જાગા|^પ્રાગજી|^અક્ષર|^બ્રહ્મ|^મૂળજી|^નારાયણ|^શ્રીકૃષ્ણ|^સહજાનંદ)/;
const ENDINGS = ['', 'નો', 'ની', 'નું', 'ના', 'નાં', 'ને', 'માં', 'થી', 'થકી', 'એ', 'ે'];
// the 'by' ending: ભગવાને but ગુરુએ / શ્રીહરિએ (after a vowel sign)
const mk = (st, end) => (end === 'એ' || end === 'ે' ? st + (/[\u0abe-\u0acc]$/.test(st) ? 'એ' : 'ે') : st + end);
const STEM = new Map(); // stem -> { cls, set, g }
for (const [cls, sets] of Object.entries(CONCEPTS))
  sets.forEach(([g, ...stems], set) => stems.forEach((st) => STEM.set(st, { cls, set, g })));
const STEMS = [...STEM.keys()].sort((x, y) => y.length - x.length);
const ZW = /[\u200c\u200d\u200e]/g;
// stem and ending of a word, or null
function split(word) {
  const w = word.replace(ZW, '');
  for (const st of STEMS) if (w.startsWith(st) && ENDINGS.includes(w.slice(st.length)) && mk(st, w.slice(st.length)) === w) return [st, w.slice(st.length) === 'ે' ? 'એ' : w.slice(st.length)];
  return null;
}
const FORMS = new Map(); // how often each stem+ending is used in the books
function buildForms(texts) {
  for (const t of texts) for (const w of words(t)) {
    const sp = split(w);
    if (sp) FORMS.set(mk(...sp), (FORMS.get(mk(...sp)) || 0) + 1);
  }
}
// 3 wrong words for stem+ending, none meaning the same as the answer or found in "shownStems"
function conceptWrong(stem, end, shownStems, r, gendered) {
  const me = STEM.get(stem);
  const ok = (st) => {
    const o = STEM.get(st);
    // nothing whose meaning is already in the shown text (ભગવાન shown: no શ્રીકૃષ્ણ either)
    const shownSet = [...shownStems].some((x) => STEM.get(x).cls === o.cls && STEM.get(x).set === o.set);
    return !shownSet && !(o.cls === me.cls && o.set === me.set) && (end !== '' || !gendered || o.g === me.g);
  };
  const classes = me.cls === 'person' ? ['person'] : me.cls === 'fault' ? ['fault'] : [me.cls, me.cls === 'virtue' ? 'practice' : 'virtue'];
  for (let c = 1; c <= classes.length; c++) {
    const usable = STEMS.filter((st) => classes.slice(0, c).includes(STEM.get(st).cls) && ok(st));
    // one word per meaning; a form the books really use comes first
    const bySet = new Map();
    for (const st of shuffled(usable.sort(), r)) {
      const k = STEM.get(st).cls + STEM.get(st).set;
      const cur = bySet.get(k);
      if (!cur || (FORMS.get(mk(st, end)) || 0) > (FORMS.get(mk(cur, end)) || 0)) bySet.set(k, st);
    }
    const pool = [...bySet.values()];
    if (pool.length < 3) continue;
    const used = shuffled(pool, r).sort((x, y) => Math.sign(FORMS.get(mk(y, end)) || 0) - Math.sign(FORMS.get(mk(x, end)) || 0));
    return shuffled(used.slice(0, Math.min(used.length, 5)), r).slice(0, 3).map((st) => mk(st, end));
  }
  return null;
}
// Does the word after the blank agree in gender with it (કરવો / કરવી / કરવું, થયો / થઈ)? "કરું", "છે" do not.
function genderedNext(sent, ti) {
  const next = (sent.split(/(\s+)/)[ti + 2] || '').replace(PUNCT, '');
  return /(વો|વી|વું|વાં|યો|યું|યાં|ઈ|ેલો|ેલી|ેલું)$/.test(next);
}
// Up to "count" concept blanks from one passage (the sentence and its neighbour are shown)
function concepts(part, tag, name, ref, evidence, text, k, count, label) {
  const sents = text.split(/(?<=[.?!।])\s+/).filter(Boolean);
  const cand = [];
  sents.forEach((st, si) => st.split(/(\s+)/).forEach((tk, ti) => {
    const core = tk.replace(PUNCT, '');
    const sp = !/^\s+$/.test(tk) && core && split(core);
    if (!sp) return;
    const toks = st.split(/(\s+)/);
    const near = [toks[ti - 2], toks[ti + 2]].map((x) => (x || '').replace(PUNCT, '').replace(ZW, ''));
    // Sanskrit lines (mantras) are left alone
    if (/[।॥]/.test(st)) return;
    if (STEM.get(sp[0]).cls === 'person' && near.some((x) => x && (NAME_NEAR.test(x) || STEM.get(split(x)?.[0])?.cls === 'person'))) return;
    cand.push([si, ti, core, ...sp]);
  }));
  const chosen = [];
  const usedStem = new Set();
  for (const [si, ti, core, stem, end] of shuffled(cand, rng(`gr-${part}-${tag}-${k}`))) {
    if (usedStem.has(stem) || chosen.some((c) => c[0] === si && Math.abs(c[1] - ti) <= 8)) continue;
    let shown = [...(si > 0 ? [sents[si - 1]] : []), sents[si]];
    if (words(shown.join(' ')).length < 12 && si + 1 < sents.length) shown.push(sents[si + 1]);
    const shownStems = new Set();
    for (const w of words(shown.join(' '))) {
      const sp = split(w);
      if (sp) shownStems.add(sp[0]);
      // plurals too (ગુરુઓનું, સંતોને)
      const bare = w.replace(ZW, '');
      for (const st of STEMS) if (bare.startsWith(st + 'ઓ') || bare.startsWith(st + 'ો')) shownStems.add(st);
    }
    // the same word elsewhere in what is shown would give the answer away
    const same = words(shown.join(' ')).filter((w) => w.replace(ZW, '').includes(stem)).length; // also inside other words (ગુરુધર્મ, અધર્મ)
    if (same > 1) continue;
    const wrong = conceptWrong(stem, end, shownStems, rng(`gr-${part}-${tag}-${k}-${si}-${ti}`), genderedNext(sents[si], ti));
    if (!wrong) continue;
    usedStem.add(stem);
    chosen.push([si, ti, core, mk(stem, end), wrong, si > 0 ? si - 1 : si, shown.length]);
    if (chosen.length === count) break;
  }
  chosen.sort((x, y) => x[0] - y[0] || x[1] - y[1]).forEach(([si, ti, core, right, wrong, from, len], n) => {
    const id = `gr-${part}-${tag}-${k}-${n + 1}`;
    const r = rng(id);
    const out = sents.slice(from, from + len);
    const toks = sents[si].split(/(\s+)/);
    toks[ti] = toks[ti].replace(core, '_____');
    out[si - from] = toks.join('');
    const options = shuffled([right, ...wrong], r);
    add(part, id, `${label}: “${out.join(' ')}”`, { options, answer: options.indexOf(right) }, ref, name, evidence);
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
    const sameMeaning = (j) => items[j].meaning === x.meaning;
    const ref = `${name} ${gu(x.no)}`;
    // a meaning shared by several shloks is asked (A, C, K) only once, for its first shlok
    const first = items.findIndex((y) => y.meaning === x.meaning) === k;
    // A: meaning -> shlok number
    if (first) add(part, id('a'), `નીચેનો ભાવાર્થ ${name}ના કયા શ્લોકનો છે? “${x.meaning}”`,
      pick(k, byMeaning, (j) => `શ્લોક ${gu(items[j].no)}`, rng(id('a')), sameMeaning), ref, name, x.shlok);
    // B: shlok -> meaning
    add(part, id('b'), `${name}નો આ શ્લોક: “${x.shlok}” — તેનો ભાવાર્થ કયો?`,
      pick(k, byMeaning, (j) => items[j].meaning, rng(id('b'))), ref, name, x.shlok);
    // C: meaning -> shlok text
    if (first) add(part, id('c'), `${name}નો કયો શ્લોક આ ભાવાર્થ ધરાવે છે? “${x.meaning}”`,
      pick(k, byMeaning, (j) => items[j].shlok, rng(id('c')), sameMeaning), ref, name, x.shlok);
    // D: first half of the shlok -> its second half
    if (x.lines.length > 1) {
      const sec = (j) => items[j].lines.slice(half(items[j])).join(' / ');
      add(part, id('d'), `${name}ના આ શ્લોકની શરૂઆત: “${x.lines.slice(0, half(x)).join(' / ')}” — તેની આગળની પંક્તિ કઈ?`,
        pick(k, bySecond, sec, rng(id('d'))), ref, name, x.shlok);
    }
    // K: key word of the meaning blanked (wrong options: other key words of the same kind)
    if (first) concepts(part, 'k', name, ref, x.shlok, x.meaning, x.no, 2, `${name}ના શ્લોક ${gu(x.no)}ના ભાવાર્થનું વાક્ય પૂર્ણ કરો`);
    // E: shlok number -> meaning
    add(part, id('e'), `${name}ના ${gu(x.no)} મા શ્લોકનો ભાવાર્થ કયો?`,
      pick(k, byMeaning, (j) => items[j].meaning, rng(id('e')), sameMeaning), ref, name, x.shlok);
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
    // K: key word blanked (up to 3 per passage)
    concepts(part, 'k', name, ref, x.text, x.text, k + 1, 3, `${name}નું આ વાક્ય પૂર્ણ કરો`);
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
buildForms([...yg.map((r) => r[1].replace(/\s*\n\s*/g, ' ')), ...sp.map((r) => CLEAN.sp(r[2])), ...sd.map((r) => CLEAN.sd(r[2]))]);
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
