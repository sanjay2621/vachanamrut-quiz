import { useEffect, useMemo, useState } from 'react';
import { useLang } from '../i18n.js';
import { norm, searchTerms, matchesAll, Highlight } from '../textSearch.jsx';

// વચનામૃત પ્રશ્નો (admin tab #/enabledisablequizes/prashna): every question asked in each Vachanamrut.
// public/data/prashna.json: { topics: [{id, gu, en}], questions: { "<vachno>": [{ by: [asker…], intro, q, t: [topicId…] }] } },
// built by scripts/build-prashna.mjs. Two views: by Vachanamrut and by subject (questions on one subject together).
// Texts are Gujarati in both languages.
let cache = null;

export default function Prashna({ data }) {
  const { t, num, link, lang } = useLang();
  const [prashna, setPrashna] = useState(cache);
  const [failed, setFailed] = useState(false);
  const [sec, setSec] = useState('all');
  const [asker, setAsker] = useState('');
  const [view, setView] = useState('vach'); // 'vach' | 'topic'
  const [topic, setTopic] = useState('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (cache) return undefined;
    let cancelled = false;
    fetch('/data/prashna.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        cache = d;
        if (!cancelled) setPrashna(d);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const askers = useMemo(() => {
    const m = new Map();
    for (const list of Object.values(prashna?.questions || {})) for (const x of list) for (const b of x.by) m.set(b, (m.get(b) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [prashna]);

  if (failed) return <p className="center-msg">{t('loadError', { e: 'prashna.json' })}</p>;
  if (!prashna) return <div className="center-msg">{t('loading')}</div>;

  const terms = searchTerms(query);
  const filtering = terms.length > 0 || asker !== '';
  // Numbers stay those of the full list, so a question keeps its place while filtering.
  // A search matching the ref or title keeps all the questions of that Vachanamrut.
  const groups = data.vachanamruts.map((v) => {
    const all = (prashna.questions[v.vachno] || []).map((x, i) => ({ ...x, no: i + 1 }));
    const head = norm(`${v.ref} ${v.title}`);
    const items = all.filter(
      (x) => (!asker || x.by.includes(asker)) && (!terms.length || matchesAll(`${head} ${norm(`${x.intro} ${x.q}`)}`, terms))
    );
    return { v, all, items };
  });
  const matching = groups.filter((g) => g.items.length || !filtering);
  const visible = matching.filter((g) => sec === 'all' || g.v.section === sec);
  const total = (gs) => gs.reduce((n, g) => n + g.items.length, 0);
  const topicName = (id) => prashna.topics.find((x) => x.id === id)?.[lang === 'gu' ? 'gu' : 'en'] || id;
  const byTopic = prashna.topics
    .map((tp) => ({ ...tp, items: visible.flatMap((g) => g.items.filter((x) => x.t.includes(tp.id)).map((x) => ({ ...x, v: g.v }))) }))
    .filter((tp) => tp.items.length || tp.id === topic);
  const openTopic = (id) => {
    setView('topic');
    setTopic(id);
    window.scrollTo({ top: 0 });
  };
  const body = (x) => (
    <>
      <small lang="gu">{x.by.join(', ')}</small>
      <p lang="gu">
        {x.intro && <span className="prashna-intro"><Highlight text={x.intro} terms={terms} /> </span>}
        “<Highlight text={x.q} terms={terms} />”
      </p>
      <div className="prashna-topics">
        {x.t.map((id) => (
          <button key={id} type="button" className="mini-chip" onClick={() => openTopic(id)}>{topicName(id)}</button>
        ))}
      </div>
    </>
  );

  return (
    <div className="prashna">
      <nav className="modes" aria-label={t('prashnaViews')}>
        {['vach', 'topic'].map((id) => (
          <button key={id} type="button" className={view === id ? 'mode on' : 'mode'} aria-pressed={view === id} onClick={() => setView(id)}>
            {t(id === 'vach' ? 'prashnaByVach' : 'prashnaByTopic')}
          </button>
        ))}
      </nav>
      <input
        className="search"
        type="search"
        placeholder={t('prashnaSearch')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t('prashnaSearch')}
      />
      <label className="prashna-asker">
        {t('prashnaAsker')}
        <select value={asker} onChange={(e) => setAsker(e.target.value)} lang="gu">
          <option value="">{t('all')}</option>
          {askers.map(([name, n]) => (
            <option key={name} value={name}>{`${name} (${num(n)})`}</option>
          ))}
        </select>
      </label>
      <div className="chips">
        <button type="button" className={sec === 'all' ? 'chip on' : 'chip'} onClick={() => setSec('all')}>
          {t('all')} <span className="chip-count">{num(total(matching))}</span>
        </button>
        {data.sections.map((s) => (
          <button key={s.id} type="button" className={sec === s.id ? 'chip on' : 'chip'} onClick={() => setSec(s.id)}>
            {s.name} <span className="chip-count">{num(total(matching.filter((g) => g.v.section === s.id)))}</span>
          </button>
        ))}
      </div>
      <p className="card-meta">
        {t('prashnaCount', { a: num(total(visible)), b: num(visible.filter((g) => g.items.length).length) })}
      </p>

      {view === 'topic' && (
        <>
          <div className="chips prashna-topic-chips" aria-label={t('pickSubject')}>
            <button type="button" className={topic === 'all' ? 'chip on' : 'chip'} onClick={() => setTopic('all')}>{t('prashnaAllTopics')}</button>
            {byTopic.map((tp) => (
              <button key={tp.id} type="button" className={topic === tp.id ? 'chip on' : 'chip'} onClick={() => setTopic(tp.id)}>
                {topicName(tp.id)} <span className="chip-count">{num(tp.items.length)}</span>
              </button>
            ))}
          </div>
          {byTopic.filter((tp) => topic === 'all' || tp.id === topic).map((tp) => (
            <details key={`${tp.id}-${topic}`} className="admin-kind" open={topic !== 'all'}>
              <summary>{topicName(tp.id)} <span className="chip-count">{num(tp.items.length)}</span></summary>
              {!tp.items.length && <p className="center-msg">{t('nothingFound')}</p>}
              <ol className="prashna-list">
                {tp.items.map((x) => (
                  <li key={`${x.v.vachno}-${x.no}`}>
                    <div className="sk-head">
                      <a href={link(x.v.vachno)} target="_blank" rel="noreferrer" className="sk-ref">{x.v.ref}</a>
                      <span className="sk-title">{x.v.title}</span>
                    </div>
                    {body(x)}
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </>
      )}

      {!visible.length && <p className="center-msg">{t('nothingFound')}</p>}
      {view === 'vach' && data.sections.map((s) => {
        const list = visible.filter((g) => g.v.section === s.id);
        if (!list.length) return null;
        return (
          <section key={s.id} className="sk-group">
            <h2>{s.name}</h2>
            {list.map(({ v, items }) => (
              <article key={v.vachno} className="prashna-vach">
                <div className="sk-head">
                  <a href={link(v.vachno)} target="_blank" rel="noreferrer" className="sk-ref">{v.ref}</a>
                  <span className="sk-title">{v.title}</span>
                  {items.length > 0 && <span className="chip-count">{t('prashnaN', { n: num(items.length) })}</span>}
                </div>
                {items.length ? (
                  <ol className="prashna-list">
                    {items.map((x) => (
                      <li key={x.no} value={x.no}>
                        {body(x)}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="card-meta">{t('prashnaNone')}</p>
                )}
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}
