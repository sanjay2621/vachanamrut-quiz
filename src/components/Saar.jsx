import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';
import { norm, searchTerms, matchesAll, Highlight } from '../textSearch.jsx';

// વચનામૃત સાર section (#/saar): for each Vachanamrut the subjects it discusses (the sabha questions,
// or the main points where Shriji Maharaj speaks on his own) with a short answer of at most six words.
// public/data/saar.json: { "<vachno>": [[subject, answer], …] }, built by scripts/build-saar.mjs from
// the hand-written scripts/saar.json. Texts are Gujarati in both languages.
let cache = null;

export default function Saar({ data }) {
  const { t, num, link } = useLang();
  const [saar, setSaar] = useState(cache);
  const [failed, setFailed] = useState(false);
  const [sec, setSec] = useState('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (cache) return undefined;
    let cancelled = false;
    fetch('/data/saar.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        cache = d;
        if (!cancelled) setSaar(d);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return <p className="center-msg">{t('loadError', { e: 'saar.json' })}</p>;
  if (!saar) return <div className="center-msg">{t('loading')}</div>;

  const terms = searchTerms(query);
  // A search matching the ref or title keeps every point of that Vachanamrut
  const groups = data.vachanamruts
    .map((v) => {
      const all = (saar[v.vachno] || []).map(([s, a], i) => ({ s, a, no: i + 1 }));
      const head = norm(`${v.ref} ${v.title}`);
      const items = terms.length ? all.filter((x) => matchesAll(`${head} ${norm(`${x.s} ${x.a}`)}`, terms)) : all;
      return { v, items };
    })
    .filter((g) => g.items.length);
  const visible = groups.filter((g) => sec === 'all' || g.v.section === sec);
  const total = (gs) => gs.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="prashna saar">
      <h1>{t('saarTitle')}</h1>
      <p className="card-meta">{t('saarIntro')}</p>
      <input
        className="search"
        type="search"
        placeholder={t('saarSearch')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t('saarSearch')}
      />
      <div className="chips">
        <button type="button" className={sec === 'all' ? 'chip on' : 'chip'} onClick={() => setSec('all')}>
          {t('all')} <span className="chip-count">{num(groups.length)}</span>
        </button>
        {data.sections.map((s) => (
          <button key={s.id} type="button" className={sec === s.id ? 'chip on' : 'chip'} onClick={() => setSec(s.id)}>
            {s.name} <span className="chip-count">{num(groups.filter((g) => g.v.section === s.id).length)}</span>
          </button>
        ))}
      </div>
      <p className="card-meta">{t('saarCount', { a: num(total(visible)), b: num(visible.length) })}</p>

      {!visible.length && <p className="center-msg">{t('nothingFound')}</p>}
      {data.sections.map((s) => {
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
                </div>
                <ol className="saar-list" lang="gu">
                  {items.map((x) => (
                    <li key={x.no} value={x.no}>
                      <span className="saar-s"><Highlight text={x.s} terms={terms} /></span>
                      <span className="saar-a"><Highlight text={x.a} terms={terms} /></span>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}
