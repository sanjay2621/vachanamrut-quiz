import { useEffect, useMemo, useState } from 'react';
import { useLang } from '../i18n.js';
import { norm, searchTerms, matchesAll, Highlight } from '../textSearch.jsx';

// વચનામૃત પ્રશ્નો (admin tab #/enabledisablequizes/prashna): every question asked in each Vachanamrut.
// public/data/prashna.json: { "<vachno>": [{ by: [asker…], intro, q }] }, built by scripts/build-prashna.mjs.
// Texts are Gujarati in both languages.
let cache = null;

export default function Prashna({ data }) {
  const { t, num, link } = useLang();
  const [prashna, setPrashna] = useState(cache);
  const [failed, setFailed] = useState(false);
  const [sec, setSec] = useState('all');
  const [asker, setAsker] = useState('');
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
    for (const list of Object.values(prashna || {})) for (const x of list) for (const b of x.by) m.set(b, (m.get(b) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [prashna]);

  if (failed) return <p className="center-msg">{t('loadError', { e: 'prashna.json' })}</p>;
  if (!prashna) return <div className="center-msg">{t('loading')}</div>;

  const terms = searchTerms(query);
  const filtering = terms.length > 0 || asker !== '';
  // Numbers stay those of the full list, so a question keeps its place while filtering.
  // A search matching the ref or title keeps all the questions of that Vachanamrut.
  const groups = data.vachanamruts.map((v) => {
    const all = (prashna[v.vachno] || []).map((x, i) => ({ ...x, no: i + 1 }));
    const head = norm(`${v.ref} ${v.title}`);
    const items = all.filter(
      (x) => (!asker || x.by.includes(asker)) && (!terms.length || matchesAll(`${head} ${norm(`${x.intro} ${x.q}`)}`, terms))
    );
    return { v, all, items };
  });
  const matching = groups.filter((g) => g.items.length || !filtering);
  const visible = matching.filter((g) => sec === 'all' || g.v.section === sec);
  const total = (gs) => gs.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="prashna">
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
                  {items.length > 0 && <span className="chip-count">{t('prashnaN', { n: num(items.length) })}</span>}
                </div>
                {items.length ? (
                  <ol className="prashna-list" lang="gu">
                    {items.map((x) => (
                      <li key={x.no} value={x.no}>
                        <small>{x.by.join(', ')}</small>
                        <p>
                          {x.intro && <span className="prashna-intro"><Highlight text={x.intro} terms={terms} /> </span>}
                          “<Highlight text={x.q} terms={terms} />”
                        </p>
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
