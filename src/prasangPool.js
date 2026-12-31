// Every prasang on the site, for the builder's automatic selection: PSM biography parts,
// Adhiveshan prasangs, the pravachan library and the પ્રસંગ page. Keys, titles and sources
// match the ones PickBox uses, so an automatic pick is the same pick as a ticked one.
import { norm } from './textSearch.jsx';
import { loadTags, tagKey } from './prasangTags.js';

const get = (name) =>
  fetch(`/data/${name}.json`, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    return r.json();
  });

async function loadPsm({ t, num, lang }) {
  const index = await get('psm');
  const texts = Object.assign({}, ...(await Promise.all(index.parts.map((p) => get(`psm-${p.n}`)))));
  const partName = new Map(index.parts.map((p) => [p.n, lang === 'gu' ? p.gu : p.en]));
  const topicName = new Map(index.topics.map((x) => [x.id, x.gu]));
  return index.prasangs
    .filter((p) => texts[p.id])
    .map((p) => ({
      key: `psm-${p.id}`,
      source: `${partName.get(p.part)}, ${t('psmPage', { n: num(p.page) })}`,
      title: p.title,
      text: texts[p.id].join('\n'),
      topics: (p.topics || []).map((id) => topicName.get(id)).filter(Boolean),
    }));
}

async function loadAdhiveshan({ t, num }) {
  const data = await get('adhiveshan');
  return data.prasangs.map((p) => ({
    key: `adh-gu-${p.n}`,
    source: `${t('prasangTab')} ${num(p.n)}`,
    title: p.title,
    text: p.paras.join('\n'),
  }));
}

async function loadLibrary({ t }) {
  const data = await get('pravachan');
  return data.pravachans.flatMap((pv) =>
    pv.sections.flatMap((s, si) =>
      s.items.flatMap((it, ii) =>
        it.type === 'prasang'
          ? [{
              key: `pv-${pv.id}-${si}-${ii}`,
              source: `${t('pickFromPravachan')}: ${pv.title}${pv.subtitle ? ` (${pv.subtitle})` : ''}`,
              title: it.title || pv.title,
              text: it.text,
            }]
          : []
      )
    )
  );
}

async function loadOwn({ t }) {
  const data = await get('prasang');
  return data.prasangs.map((p) => ({
    key: `own-${p.id}`,
    source: `${t('prasangTitle')}: ${p.subject}`,
    title: `${p.subject} — ${p.text.slice(0, 40)}…`,
    text: p.text,
    topics: [p.subject],
  }));
}

// The best keyword matches, best first. words[0] is the subject itself and counts double
export async function findPrasangs(words, labels, limit) {
  const [lists, tags] = await Promise.all([
    Promise.all([loadPsm(labels), loadAdhiveshan(labels), loadLibrary(labels), loadOwn(labels)]),
    loadTags(),
  ]);
  // Matched at the start of a word, so સંગ does not match inside સત્સંગ; endings still do
  const terms = words
    .map(norm)
    .filter((w) => w.length > 1)
    .map((w) => new RegExp(`(?<![\\p{L}\\p{M}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'gu'));
  const seen = new Set();
  return lists
    .flat()
    .map((p) => {
      const title = norm(p.title);
      const body = norm(p.text);
      const marks = [...(p.topics || []), ...(tags.tags[tagKey(p.key)] || [])].map(norm);
      let score = 0;
      terms.forEach((w, i) => {
        const weight = i ? 1 : 2;
        if (title.match(w)) score += 8 * weight;
        if (marks.some((m) => m.match(w))) score += 8 * weight;
        const hits = (body.match(w) || []).length;
        if (hits) score += (3 + Math.min(hits, 5)) * weight;
      });
      return { ...p, body, score };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .filter((p) => {
      // The same incident told in two places is offered only once
      const head = p.body.replace(/\s+/g, '').slice(0, 80);
      return !seen.has(head) && seen.add(head);
    })
    .slice(0, limit)
    .map(({ key, source, title, text }) => ({ key, source, title, text }));
}
