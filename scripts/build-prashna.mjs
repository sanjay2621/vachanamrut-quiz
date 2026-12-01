// Builds public/data/prashna.json (admin tab વચનામૃત પ્રશ્નો): every question asked in the sabha of each
// Vachanamrut, in order, copied exactly from the cached Gujarati text with the narration that introduces it.
//   { topics: [{id, gu, en}], questions: { "<vachno>": [{ by: [asker…], intro, q, t: [topicId…] }] } }
//   (Vachanamrut without any question have no entry)
// Topics were assigned by reading each question (scripts/prashna-topics.json: [vachno, first words, topicIds]
// in question order); the build throws when a question has no topics there or the list no longer lines up.
//
// A question is
//   1. a quoted passage introduced by પૂછ્યું / પ્રશ્ન પૂછ્યો / આશંકા કરી …, or
//   2. a quoted passage that ends in "?" (someone only "બોલ્યા", but asked), or
//   3. a passage listed in EXTRA: questions inside a longer talk or without a question mark.
// DROP lists passages matched by 1–2 that are not questions. Rhetorical questions inside an answer
// (“… તે કેવો છે? તો …”) are not questions of the sabha; all of them were read and left out by hand.
// The build throws when a DROP/EXTRA passage is no longer found or a question has no asker.
// Run: npm run build-prashna   (needs the cache: npm run fetch-text)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_VACHNOS } from './vachnos.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(here, '.cache');

// [vachno, words the passage starts with]
const DROP = [
  [33, 'કહો તો તમને એક પ્રશ્ન પૂછું?'],
  [51, 'માયિક વસ્તુએ કરીને'], // restates the question just asked
  [62, 'એ જે ઓગણચાળીસ'], // second half of a question, see EXTRA
  [80, 'ઉપરલે ગુણે શું થાય?'],
  [97, 'આ દેહ, ઇન્દ્રિયો ને અંતઃકરણ તેને જાણનારો'], // restates the question just asked
  [115, 'જેણે શાસ્ત્રે કરીને ભગવાનને જાણ્યા'],
  [118, 'માટે મોક્ષને કરે'], // second half of a question, see EXTRA
  [213, 'જીવોના કલ્યાણને અર્થે આ ભરતખંડમાં'],
  [220, 'શિવ, બ્રહ્મા, શૃંગિ ઋષિ'], // answers an answer
  [270, 'નિવૃત્તિ ને પ્રવૃત્તિ એ બે પ્રકારનાં'],
];

// [vachno, first words, last words, asker?]: the passage from the first to the last words
const EXTRA = [
  [32, 'જેમ વિમુખ જીવ ગ્રામ્ય પંચવિષયમાં', 'વિષયી થયા છો કે નહીં?'],
  [32, 'જેમ પક્ષી ચારો કરીને', 'વિરામ કરો છો?’'],
  [43, 'શ્રીમદ્‌ભાગવત પુરાણમાં કહ્યું છે જે, ‘જે ભગવાનના ભક્ત હોય', 'એ પ્રશ્ન છે.', 'શ્રીજીમહારાજ'],
  [62, 'શ્રીમદ્‌ભાગવતમાં કહ્યું છે જે,', 'કેવી રીતે આવે છે?', 'સ્વયંપ્રકાશાનંદ સ્વામી'],
  [68, 'ઓગ', 'એ પ્રશ્ન છે.'],
  [69, 'હે મહારાજ! અમે એ જ તમને પ્રશ્ન', 'યથાર્થ હોય તેમ કહો.', 'મુનિ'],
  [78, '', 'તેનું કોઈ વચન ભણી દેખાડો?'],
  [91, 'શાસ્ત્રને વિષે તો પરમેશ્વરનું સમર્થપણું', 'એનો નિશ્ચય ટળી ગયો?'],
  [92, 'કોણ ભગવાનના ધામને', 'એક તો બતાવો!'],
  [92, '', 'તે કેવા સુખને પામશે? એ પ્રશ્ન છે.'],
  [93, 'બે પ્રકારના ભગવાનના ભક્ત છે', 'એ પ્રશ્ન છે.'],
  [98, '', 'તેની બુદ્ધિમાં શો દોષ છે?'],
  [107, '', 'ત્યાગ કરે કે ન કરે? એ પ્રશ્ન છે.'],
  [110, 'એ ચાર માંહીલાં', 'તે કહો.'],
  [118, 'માયામાં તે કેવળ દુઃખ છે', 'એ પ્રશ્ન છે.'],
  [118, 'માયામાંથી ઊપજ્યા એવા જે', 'કેવી રીતે દુઃખદાયી છે?', 'શ્રીજીમહારાજ'],
  [122, 'પૂર્વે જે આચાર્ય થઈ ગયા', 'તે તેમ કહો.'],
  [127, 'ભગવાનમાં હેત હોય તથા ધર્મમાં નિષ્ઠા', 'પોતપોતાનો વિચાર તે કહો.'],
  [136, 'જે ભગવાનને ભજતા હોય તેને મોટી પદવી', 'તેને કેમ કરવું?'],
  [139, 'આ સંસારમાં કેટલાક યવન', 'સાચો છે કે કલ્પિત છે?'],
  [153, 'સમાધિનિષ્ઠ પુરુષ થાય છે', 'કે નથી પામતી? એ પ્રશ્ન છે.'],
  [154, 'જીવને સ્વપ્ન અવસ્થાને વિષે', 'સૃષ્ટિ સૃજી આપે છે?'],
  [158, 'એક તો ભગવાનનો ભક્ત ત્યાગી છે', 'કે અધિક-ન્યૂન થશે?'],
  [166, 'પ્રથમ અમે અમારા અંગની વાત', 'તે કહેજ્યો.'],
  [188, 'એ અમે અમારું અંગ છે', 'જે અંગ હોય તે કહો.', 'શ્રીજીમહારાજ'],
  [200, 'ભગવાનનો ભક્ત હોય તે દેહ મૂકીને', 'એ પ્રશ્ન છે.'],
  [205, 'એ શ્લોકમાં શ્રીકૃષ્ણ ભગવાને', 'એ પ્રશ્ન છે.', 'મુક્તાનંદ સ્વામી'],
  [224, 'તમે તમારું એ બેમાંથી', 'તે કહો.'],
  [233, 'માટે મને તમારો સિદ્ધાંત', 'કૃપા કરીને કહો.', 'બ્રાહ્મણ'],
  [234, 'ઇન્દ્રિયો ને મન એ બેને', 'એ પ્રશ્ન છે.'],
  [239, 'ભગવાનનો ભક્ત હોય તેને અવગુણવાળાનો', 'એ પ્રશ્ન છે.'],
  [255, '‘વિષયા વિનિવર્તન્તે', 'અર્થ કરો.'],
  [269, 'હે મહારાજ! એમને વિષે', 'તે કહો.'],
];

// Askers the narration only points at ("તેણે", "પોતે"…) or names in an unusual form: [vachno, words of intro, asker]
const ASKER = [
  [31, 'તે મુનિએ', 'યોગાનંદ મુનિ'],
  [31, 'યોગાનંદ મુનિએ', 'યોગાનંદ મુનિ'],
  [33, 'એમ પૂછ્યું જે', 'શ્રીજીમહારાજ'],
  [44, 'વાલા ધ્રુવ', 'વાલા ધ્રુવ'],
  [46, 'વેદાંતી બ્રાહ્મણ', 'વેદાંતી બ્રાહ્મણ'],
  [73, 'પછી આશંકા કરી', 'ગોપાળાનંદ સ્વામી'],
  [103, 'ગૃહસ્થ', 'ગૃહસ્થ હરિભક્ત'],
  [116, 'પોતે એમ', 'શ્રીજીમહારાજ'],
  [199, 'આનંદ સ્વામીને', 'શ્રીજીમહારાજ'],
  [210, 'તેણે', 'ભગુભાઈ'],
  [211, 'મુક્તાનંદ સ્વામીને', 'મુક્તાનંદ સ્વામી'],
  [213, 'તેણે', 'ભગુભાઈ'],
];

// Askers other than "… સ્વામી": [words of the narration, name]
const NAMES = [
  ['ગોવર્ધનભાઈએ', 'ગોવર્ધનભાઈ'], ['હરજીએ', 'હરજી ઠક્કર'], ['હરજી ઠક્કરે', 'હરજી ઠક્કર'], ['મયારામ ભટ્ટે', 'મયારામ ભટ્ટ'],
  ['દીનાનાથ ભટ્ટે', 'દીનાનાથ ભટ્ટ'], ['કાકાભાઈએ', 'કાકાભાઈ'], ['જીવાભાઈએ', 'જીવાભાઈ'], ['સોમલે ખાચરે', 'સોમલો ખાચર'],
  ['સોમલો ખાચર બોલ્યા', 'સોમલો ખાચર'], ['માતરે ધાધલે', 'માતરો ધાધલ'], ['સુરાખાચરે', 'સુરો ખાચર'], ['નાજે ભક્તે', 'નાજો ભક્ત'],
  ['નાજે જોગિયે', 'નાજો જોગિયો'], ['શુકમુનિએ', 'શુકમુનિ'], ['મુનિબાવે', 'મુનિબાવા'], ['કાશીદાસે', 'કાશીદાસ'],
  ['અયોધ્યાપ્રસાદજીએ', 'અયોધ્યાપ્રસાદજી'], ['રઘુવીરજીએ', 'રઘુવીરજી'], ['રઘુવીરજી તેમણે', 'રઘુવીરજી'],
  ['પુરુષોત્તમ ભટ્ટે', 'પુરુષોત્તમ ભટ્ટ'], ['શોભારામ શાસ્ત્રીએ', 'શોભારામ શાસ્ત્રી'], ['કાનદાસજીએ', 'કાનદાસજી'],
  ['ચીમનરાવજીએ', 'ચીમનરાવજી'], ['વાઘમોડિયા રામચંદ્રે', 'રામચંદ્ર વાઘમોડિયા'], ['રાજબાઈએ', 'રાજબાઈ'], ['નાથભક્તે', 'નાથભક્ત'],
  ['કુબેરસિંહ', 'કુબેરસિંહ'], ['પ્રાગજી દવેએ', 'પ્રાગજી દવે'], ['આશજીભાઈએ', 'આશજીભાઈ'], [' મુનિએ પ્રશ્ન', 'મુનિ'],
  [' મુનિ બોલ્યા', 'મુનિ'], ['મુનિ સર્વે બોલ્યા', 'મુનિ'], [' સંતે પ્રશ્ન', 'સંત'], ['પરમહંસ હતા તે બોલ્યા', 'પરમહંસ'], ['સર્વેએ કહ્યું', 'સર્વે સભા'],
];
const MAHARAJ = /શ્રીજીમહારાજે |શ્રીજીમહારાજ (?!પ્રત્યે [^ ]+ (?:ભટ્ટે|સ્વામીએ))(?:\S+ ){0,8}?(?:બોલ્યા|બોલતા|પૂછતા)|પોતે (?:જ )?(?:પ્રશ્ન|બોલ્યા)/;
// The asker's name is followed by the ergative એ, or stands before બોલ્યા
const SWAMI = /((?:મોટા |નાના )?[^\s,]+) સ્વામી(?:એ(?=[\s,])|(?= (?:બોલ્યા|અને (?:નાના )?[^\s]+ સ્વામી એ બેએ|તથા [^\s]+ સ્વામીએ|એ બેએ)))/g;

const readText = (n) => fs.readFileSync(path.join(CACHE, `${n}.txt`), 'utf8');
const lastSentence = (s) => s.split(/(?<=[.!?])\s+/).pop().trim();
// Narration before position i: from the end of the previous quote or the paragraph start
const introAt = (t, i) => {
  const b = t.slice(0, i);
  return lastSentence(b.slice(Math.max(b.lastIndexOf('”'), b.lastIndexOf('\n')) + 1));
};

function askers(n, intro) {
  const fixed = ASKER.find(([v, words]) => v === n && intro.includes(words));
  if (fixed) return [fixed[2]];
  // "X સ્વામીને … શ્રીજીમહારાજ પૂછતા હવા": Maharaj asks X
  const swamis = [...intro.matchAll(SWAMI)].map((m) => `${m[1]} સ્વામી`);
  const others = NAMES.filter(([w]) => intro.includes(w)).map(([, name]) => name);
  const found = [...new Set([...others, ...swamis])];
  if (found.length) return found;
  return MAHARAJ.test(intro) ? ['શ્રીજીમહારાજ'] : [];
}

const ASKS = /(પૂછ|પુછા|પ્રશ્ન|આશંકા)\S*(\s+\S+){0,3}\s*$/;
const problems = [];
const TOPICS = JSON.parse(fs.readFileSync(path.join(here, 'prashna-topics.json'), 'utf8'));
const topicIds = new Set(TOPICS.topics.map((x) => x.id));
const tagged = TOPICS.questions.slice();
const out = {};
const counts = {};
const usedDrop = new Set();
for (const n of ALL_VACHNOS) {
  const t = readText(n);
  const found = []; // { at, by, intro, q }
  for (const m of t.matchAll(/“([^“”]*)”/g)) {
    const b = t.slice(0, m.index);
    const full = b.slice(Math.max(b.lastIndexOf('”'), b.lastIndexOf('\n')) + 1).trim();
    const q = m[1].trim();
    if (!ASKS.test(full) && !/\?$/.test(q)) continue;
    const drop = DROP.findIndex(([v, words]) => v === n && q.startsWith(words));
    if (drop >= 0) {
      usedDrop.add(drop);
      continue;
    }
    const intro = introAt(t, m.index);
    found.push({ at: m.index + 1, by: askers(n, intro), intro, q });
  }
  for (const [v, from, to, by] of EXTRA) {
    if (v !== n) continue;
    const end = t.indexOf(to);
    // No first words: the whole quoted passage up to the last words
    let start = from ? t.lastIndexOf(from, end) : t.lastIndexOf('“', end) + 1;
    if (end < 0 || start < 0) {
      problems.push(`EXTRA not found: ${n} ${from} … ${to}`);
      continue;
    }
    // A verse is not in the cached text: the passage continues in the next paragraph after it
    const q = t.slice(start, end + to.length).replace(/\s*\n“?\s*/g, ' … ').replace(/’$/, '');
    const quote = t.lastIndexOf('“', start);
    const intro = introAt(t, quote < 0 ? start : quote);
    found.push({ at: start, by: by ? [by] : askers(n, intro), intro, q });
  }
  if (!found.length) continue;
  found.sort((a, b) => a.at - b.at);
  for (const f of found) {
    if (!f.by.length) problems.push(`no asker: ${n} «${f.intro.slice(-90)}»`);
    if (f.q.length < 8 || /\n/.test(f.q)) problems.push(`odd text: ${n} ${f.q.slice(0, 80)}`);
    f.by.forEach((x) => (counts[x] = (counts[x] || 0) + 1));
  }
  out[n] = found.map(({ by, intro, q }) => {
    const row = tagged.findIndex(([v, words]) => v === n && q.startsWith(words));
    const t = row < 0 ? [] : tagged.splice(row, 1)[0][2];
    if (!t.length || t.some((id) => !topicIds.has(id))) problems.push(`topics missing or unknown: ${n} ${q.slice(0, 40)}`);
    return { by, intro, q, t };
  });
  // A passage picked up twice (pattern + EXTRA) would be listed double
  for (const f of found) if (found.some((g) => g !== f && g.q.includes(f.q))) problems.push(`twice: ${n} ${f.q.slice(0, 60)}`);
}
DROP.forEach(([n, words], i) => !usedDrop.has(i) && problems.push(`DROP not found: ${n} ${words}`));
tagged.forEach(([n, words]) => problems.push(`prashna-topics.json: question not found: ${n} ${words}`));
if (process.argv.includes('--report')) {
  console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).map((x) => x.join(' ')).join('\n'));
  // Question introductions at a paragraph end (a verse follows), to be covered by EXTRA
  for (const n of ALL_VACHNOS) for (const m of readText(n).matchAll(/[^\n]{0,60}(?:પૂછ|પ્રશ્ન)[^“”\n]{0,20}જે,?[ \t]*\n/g)) console.log('verse:', n, m[0]);
}
if (problems.length) throw new Error(`build-prashna:\n${problems.join('\n')}`);
fs.writeFileSync(path.join(here, '..', 'public', 'data', 'prashna.json'), JSON.stringify({ topics: TOPICS.topics, questions: out }));
const total = Object.values(out).reduce((s, x) => s + x.length, 0);
console.log(`questions=${total} vachanamruts=${Object.keys(out).length}/${ALL_VACHNOS.length}`);
