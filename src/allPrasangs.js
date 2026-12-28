// Every prasang on the site in one list, for the Prapti builder (admin only, so the
// few MB of data are loaded only there). Keys match the PickBox keys after tagKey().
// Each item: { key, source, title, text, topics: [names given by the source itself] }
const LS = '\u2028';
const get = (path) => fetch(path).then((r) => (r.ok ? r.json() : null)).catch(() => null);

export async function loadAllPrasangs(lang = 'gu') {
  const [adh, psm, own, pv, made, prapti] = await Promise.all([
    get(lang === 'en' ? '/data/adhiveshan.en.json' : '/data/adhiveshan.json'),
    get('/data/psm.json'),
    get('/data/prasang.json'),
    get('/data/pravachan.json'),
    get('/data/pravachan-made.json'),
    get('/data/prapti.json'),
  ]);
  const out = [];

  if (adh)
    for (const p of adh.prasangs)
      out.push({
        key: `adh-${p.n}`,
        group: 'adh',
        source: `${adh.title} ${p.n}`,
        title: p.title,
        text: p.paras.join('\n'),
        topics: [adh.categories?.[p.cat]?.name || adh.categories?.[p.cat]].filter((x) => typeof x === 'string'),
      });

  if (psm) {
    const topicName = Object.fromEntries(psm.topics.map((tp) => [tp.id, lang === 'en' ? tp.en : tp.gu]));
    const parts = [...new Set(psm.prasangs.map((p) => p.part))];
    const texts = Object.fromEntries(await Promise.all(parts.map(async (n) => [n, (await get(`/data/psm-${n}.json`)) || {}])));
    for (const p of psm.prasangs) {
      const paras = texts[p.part][p.id];
      if (!paras) continue;
      out.push({
        key: `psm-${p.id}`,
        group: 'psm',
        source: `PSM ${p.part}, ${p.year}, પાન ${p.page}`,
        title: p.title,
        text: paras.map((x) => (x.startsWith('> ') ? x.slice(2).split(LS).join('\n') : x.replace(/^§ /, '').split(LS).join(' '))).join('\n'),
        topics: p.topics.map((id) => topicName[id]).filter(Boolean),
      });
    }
  }

  if (own)
    for (const p of own.prasangs)
      out.push({ key: `own-${p.id}`, group: 'own', source: p.subject, title: `${p.subject} — ${p.text.slice(0, 40)}…`, text: p.text, topics: [p.subject] });

  for (const lib of [pv, made])
    for (const p of lib?.pravachans || [])
      p.sections.forEach((s, si) =>
        s.items.forEach((it, ii) => {
          if (it.type !== 'prasang') return;
          out.push({
            key: `pv-${p.id}-${si}-${ii}`,
            group: 'pv',
            source: p.title,
            title: it.title || s.heading || p.title,
            text: it.text,
            topics: [p.subject].filter(Boolean),
          });
        })
      );

  for (const d of prapti?.days || [])
    (d.prasangs || []).forEach((p, i) =>
      out.push({
        key: `prapti-${d.from || d.date}-${i}`,
        group: 'prapti',
        source: `પ્રાપ્તિનો વિચાર: ${d.title}`,
        title: p.title,
        text: p.text,
        lesson: p.lesson,
        topics: [d.title],
      })
    );

  return { list: out, prapti };
}
