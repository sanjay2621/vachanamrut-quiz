// Pravachan builder: asks Gemini (the admin's own key) only for connecting text and for the
// ids of fitting references. Prasangs and scripture lines are always inserted from the
// site's own data, so the AI cannot change them or invent a reference.
import { norm } from './textSearch.jsx';

const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
const RETRY_NEXT = [404, 429, 500, 503];

async function ask(model, key, prompt) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.5, responseMimeType: 'application/json' },
    }),
    signal: AbortSignal.timeout(180000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(`Gemini ${r.status}${j.error?.message ? `: ${j.error.message}` : ''}`);
    e.status = r.status;
    throw e;
  }
  const c = j.candidates?.[0];
  const text = (c?.content?.parts || []).map((p) => p.text || '').join('');
  if (c?.finishReason !== 'STOP' || !text) throw new Error(`Gemini: ${c?.finishReason || 'empty'}`);
  return JSON.parse(text);
}

// Busy (503) and rate-limit (429) answers usually pass, so both models are tried again
const WAITS = [0, 5000, 15000, 30000];

async function askJson(key, prompt) {
  let last;
  for (const wait of WAITS) {
    if (wait) await new Promise((done) => setTimeout(done, wait));
    for (const model of MODELS) {
      try {
        return await ask(model, key, prompt);
      } catch (e) {
        last = e;
        if (e.status && !RETRY_NEXT.includes(e.status)) throw e;
      }
    }
    if (!RETRY_NEXT.includes(last.status) || last.status === 404) break;
  }
  throw last;
}

let refsPromise;
function loadRefs() {
  const get = (name) =>
    fetch(`/data/refs/${name}.json`).then((r) => {
      if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
      return r.json();
    });
  refsPromise ||= Promise.all(['vachanamrut', 'vato', 'shikshapatri', 'diksha', 'gita', 'yogigita', 'bhaktachintamani'].map(get)).catch((e) => {
    refsPromise = null;
    throw e;
  });
  return refsPromise;
}

// Best-matching reference passages for the keywords, each copied exactly from the source
export async function findRefs(words) {
  const [vach, vato, shiksha, diksha, gita, yogi, chinta] = await loadRefs();
  const terms = words.map(norm).filter((w) => w.length > 1);
  const score = (hay) => terms.reduce((a, w) => a + (hay.includes(w) ? 3 + Math.min(hay.split(w).length - 1, 3) : 0), 0);
  const top = (list, n) => list.filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, n);

  const sentences = vach.flatMap(([ref, para]) =>
    para
      .split(/(?<=[.?!।॥]["”’']?)\s+/)
      .filter((s) => s.length > 40 && s.length < 600)
      .map((text) => ({ ref, text, score: score(norm(text)) }))
  );
  const vatoHits = vato.map(([ref, category, text]) => ({
    ref,
    text,
    score: score(norm(text)) + (terms.includes(norm(category)) ? 6 : 0),
  }));
  const meant = (list) => list.map(([ref, text, meaning]) => ({ ref, text, meaning, score: score(norm(meaning)) }));
  // Gita has no Gujarati meaning: matched by the English words, only its shlok is quoted
  const gitaHits = gita.map(([ref, text, english]) => ({ ref, text, hint: english, score: score(norm(english)) }));
  const yogiHits = yogi.map(([ref, text]) => ({ ref, text, score: score(norm(text)) }));
  const chintaHits = chinta.map(([ref, text]) => ({ ref, text, score: score(norm(text)) }));

  return [
    ...top(sentences, 25).map((x, i) => ({ ...x, id: `v${i}` })),
    ...top(vatoHits, 30).map((x, i) => ({ ...x, id: `s${i}` })),
    ...top(meant(shiksha), 10).map((x, i) => ({ ...x, id: `k${i}` })),
    ...top(meant(diksha), 10).map((x, i) => ({ ...x, id: `d${i}` })),
    ...top(gitaHits, 10).map((x, i) => ({ ...x, id: `g${i}` })),
    ...top(yogiHits, 10).map((x, i) => ({ ...x, id: `y${i}` })),
    ...top(chintaHits, 10).map((x, i) => ({ ...x, id: `b${i}` })),
  ];
}

const cut = (s, n) => (s.length > n ? `${s.slice(0, n)} …` : s);

// Part of the prasang around the first keyword, enough for the AI to judge it
function excerpt(text, terms) {
  const at = Math.min(...terms.map((w) => text.indexOf(w)).filter((i) => i >= 0), text.length);
  const start = at < text.length ? Math.max(0, at - 200) : 0;
  return cut(text.slice(start), 700);
}

// The n candidates that fit the subject best, in the order they should be told
export async function selectPrasangs(key, topic, words, candidates, n) {
  if (candidates.length <= 1) return candidates;
  const want = Math.min(n, candidates.length);
  const j = await askJson(
    key,
    `BAPS સ્વામિનારાયણ સત્સંગ પ્રવચન. વિષય: "${topic}".
નીચેના પ્રસંગોમાંથી વિષયને સૌથી સારી રીતે સમજાવતા બરાબર ${want} પ્રસંગો પસંદ કરો અને પ્રવચનમાં કહેવાના ક્રમમાં ગોઠવો. એક જ ઘટના બે વાર ન લો.
JSON: {"ids": [પ્રસંગ નંબર, …]}

${candidates.map((p, i) => `[${i + 1}] ${p.title}\n${excerpt(p.text, words)}`).join('\n\n')}`
  );
  const picked = [...new Set((j.ids || []).map(Number))].map((i) => candidates[i - 1]).filter(Boolean);
  // A short answer is filled up with the best keyword matches
  for (const p of candidates) if (picked.length < want && !picked.includes(p)) picked.push(p);
  return picked.slice(0, want);
}

export async function keywords(key, topic) {
  const j = await askJson(
    key,
    `વિષય: "${topic}" (BAPS સ્વામિનારાયણ સત્સંગ પ્રવચન).
વચનામૃત, સ્વામીની વાતો, શિક્ષાપત્રી, સત્સંગ દીક્ષા, યોગી ગીતા અને ભક્તચિંતામણિના ગુજરાતી લખાણમાં આ વિષયના ફકરા શોધવા માટે ૬ થી ૧૨ શબ્દો આપો (વિષય, સમાનાર્થી, એ ગ્રંથોમાં વપરાતા શબ્દો; એક-એક શબ્દ, મૂળ રૂપ).
ભગવદ્ ગીતાના અંગ્રેજી અનુવાદમાં શોધવા માટે ૩ થી ૬ અંગ્રેજી શબ્દો પણ "english" માં આપો.
JSON: {"words": ["…"], "english": ["…"]}`
  );
  return [...new Set([topic, ...(j.words || []), ...(j.english || [])])];
}

export async function compose(key, topic, picks, refs) {
  const n = picks.length;
  const j = await askJson(
    key,
    `તમે BAPS સ્વામિનારાયણ સત્સંગ માટે ગુજરાતી પ્રવચન ગોઠવો છો. વિષય: "${topic}".
નીચેના ${n} પ્રસંગો આ જ ક્રમમાં પ્રવચનમાં આવશે. પ્રસંગો ફરી લખવાના નથી; ફક્ત જોડતું લખાણ લખવાનું છે.

નિયમો:
- "vishayPravesh": વિષય પ્રવેશ, ૪ થી ૬ વાક્ય.
- "bridges": બરાબર ${Math.max(n - 1, 0)} સાંકળી; i-મી સાંકળી પ્રસંગ i અને i+1 ને વિષય સાથે જોડે. દરેક ૨ થી ૩ વાક્ય; આગલા પ્રસંગનો સાર અને પછીના પ્રસંગ તરફ દોરી જાય. પછીના પ્રસંગની વિગત પહેલેથી ન કહો.
- "samapan": સમાપન, ૪ થી ૬ વાક્ય, પ્રાર્થના સાથે.
- સાદી, શુદ્ધ ગુજરાતી.
- તમારા લખાણમાં કોઈ અવતરણ, શ્લોક, સંદર્ભ નંબર કે પ્રસંગોમાં ન હોય એવી નવી હકીકત ન લખો. શાસ્ત્રવચન ફક્ત નીચેની યાદીમાંથી id વડે પસંદ કરવાનાં છે.
- "pravesh": વિષય પ્રવેશ પછી મૂકવા યોગ્ય ૧-૨ id. "between": [{"after": પ્રસંગ નંબર, "ids": [૧ id]}] જ્યાં ખરેખર બંધબેસતું હોય ત્યાં જ. "end": સમાપનમાં ૧-૨ id. વિષયને ખરેખર લાગુ પડતા હોય તે જ id; કોઈ ન હોય તો ખાલી.
- "extras": વિષયને લગતી ૩ થી ૫ પ્રચલિત કહેવત / સાખી / કાવ્ય પંક્તિ / સુવિચાર [{"type": "કહેવત", "text": "…"}]. ખાતરી ન હોય તે ન લખો.

પ્રસંગો:
${picks.map((p, i) => `[પ્રસંગ ${i + 1}] ${p.title}\n${cut(p.text, 2500)}`).join('\n\n')}

શાસ્ત્રવચનોની યાદી:
${refs.map((r) => `${r.id}: (${r.ref}) ${cut(r.hint || r.meaning || r.text, 500)}`).join('\n')}

JSON: {"vishayPravesh": "…", "pravesh": [], "bridges": ["…"], "between": [], "samapan": "…", "end": [], "extras": []}`
  );
  if (!j.vishayPravesh || !j.samapan || (j.bridges || []).length < n - 1) throw new Error('Gemini: incomplete answer');
  return j;
}

// The pravachan as a list of blocks; reference and prasang blocks carry source text only
export function assemble(j, picks, refs) {
  const byId = new Map(refs.map((r) => [r.id, r]));
  const used = new Set();
  const ref = (ids) =>
    (ids || [])
      .filter((id) => byId.has(id) && !used.has(id) && used.add(id))
      .map((id) => {
        const r = byId.get(id);
        return { type: 'ref', id, ref: r.ref, text: r.text, meaning: r.meaning };
      });
  return [
    { type: 'h', text: 'વિષય પ્રવેશ' },
    { type: 'p', text: j.vishayPravesh },
    ...ref(j.pravesh),
    ...picks.flatMap((p, i) => [
      ...(i ? [{ type: 'bridge', text: j.bridges[i - 1] }] : []),
      { type: 'prasang', key: p.key, source: p.source, title: p.title, text: p.text },
      ...ref((j.between || []).filter((b) => Number(b.after) === i + 1).flatMap((b) => b.ids || [])),
    ]),
    { type: 'h', text: 'સમાપન' },
    { type: 'p', text: j.samapan },
    ...ref(j.end),
  ];
}
