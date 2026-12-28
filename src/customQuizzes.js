// Admin-made custom quizzes. Built on the admin page from any Vachanamrut (all
// questions, hidden quizzes included) and saved in public/data/quiz-config.json as
//   custom: [{ id: 'custom-…', title, titleEn?, nos: [vachno…], prasangs?: [prasang no…], granth?: ["sp:45"…],
//              epics?: ["ramayan:bal"…], questions: [questionId…], created }]
// Question ids are shared by both languages, so one saved quiz works in gu and en;
// questions that exist in only one language (e.g. content questions) are skipped in
// the other. Visibility uses the same `disabled` list as every other quiz.

export const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Yogi Gita / Shikshapatri / Satsang Diksha questions (kind 'granth') belong to one shlok or
// passage: id gr-<book>-<type>-<no>[-<n>] -> key "<book>:<no>"
export const granthKey = (id) => {
  const m = /^gr-(\w+)-\w-(\d+)/.exec(id);
  return m ? `${m[1]}:${m[2]}` : null;
};

// Ramayan / Mahabharat quizzes (kind 'ramayan' | 'mahabharat', section = kanda/parva id):
// a part is picked as "<kind>:<section>"
export const EPIC_KINDS = ['ramayan', 'mahabharat'];
const epicKeyOfQuestion = (id) => {
  const m = /^(ramayan|mahabharat)-(\w+)-q/.exec(id);
  return m ? `${m[1]}:${m[2]}` : null;
};

// Questions about the given Vachanamrut from the given quiz kinds, plus the questions of
// the given Adhiveshan prasangs (kind 'prasang') and granth shloks/passages (kind 'granth'),
// and the Ramayan / Mahabharat parts, one per question id
export function customPool(quizzes, nos, kinds, prasangs = [], granth = [], epics = []) {
  const pick = new Set(nos);
  const pPick = new Set(prasangs);
  const gPick = new Set(granth);
  const ePick = new Set(epics);
  const byId = new Map();
  for (const q of quizzes) {
    if (q.kind === 'custom') continue;
    if (EPIC_KINDS.includes(q.kind)) {
      if (ePick.has(`${q.kind}:${q.section}`)) for (const x of q.questions) byId.set(x.id, x);
      continue;
    }
    if (q.kind === 'prasang') {
      for (const x of q.questions) if (pPick.has(x.n)) byId.set(x.id, x);
      continue;
    }
    if (q.kind === 'granth') {
      for (const x of q.questions) if (gPick.has(granthKey(x.id))) byId.set(x.id, x);
      continue;
    }
    if (!kinds.includes(q.kind || 'quiz')) continue;
    for (const x of q.questions) if (pick.has(x.vachno)) byId.set(x.id, x);
  }
  return [...byId.values()];
}

// `count` questions taken in turns from each Vachanamrut (so every pick is
// represented), then shuffled. count = 'all' takes the whole pool.
export function pickQuestions(pool, count) {
  const byNo = new Map();
  for (const q of shuffle(pool)) {
    const key =
      q.vachno ?? (q.n != null ? `p${q.n}` : granthKey(q.id) ? `g${granthKey(q.id)}` : epicKeyOfQuestion(q.id) || q.id);
    if (!byNo.has(key)) byNo.set(key, []);
    byNo.get(key).push(q);
  }
  const queues = shuffle([...byNo.values()]);
  const limit = count === 'all' ? pool.length : Math.min(count, pool.length);
  const picked = [];
  for (let i = 0; picked.length < limit; i++) {
    const queue = queues[i % queues.length];
    if (queue.length) picked.push(queue.pop());
  }
  return shuffle(picked);
}

// Turn the saved definitions into quiz objects for the current language's data
export function buildCustomQuizzes(quizzes, customs, lang) {
  if (!customs?.length) return [];
  const byId = new Map();
  for (const q of quizzes) if (q.kind !== 'custom') for (const x of q.questions) byId.set(x.id, x);
  return customs
    .map((c) => {
      const questions = c.questions.map((id) => byId.get(id)).filter(Boolean);
      return {
        id: `${lang === 'en' ? 'en-' : ''}${c.id}`,
        kind: 'custom',
        title: (lang === 'en' && c.titleEn) || c.title,
        covers: [...new Set(questions.map((q) => q.vachno).filter((v) => v != null))],
        ...(c.prasangs?.length ? { prasangs: c.prasangs } : {}),
        ...(c.granth?.length ? { granth: c.granth } : {}),
        ...(c.epics?.length ? { epics: c.epics } : {}),
        questions,
      };
    })
    .filter((q) => q.questions.length);
}
