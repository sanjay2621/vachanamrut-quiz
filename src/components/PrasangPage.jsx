import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';
import PickBox from './PickBox.jsx';
import { Highlightable } from './Highlights.jsx';
import PrasangTabs from './PrasangTabs.jsx';
import { norm, Highlight, searchTerms, matchesAll } from '../textSearch.jsx';

// પ્રસંગ page (#/prasang): prasangs added from the admin page, grouped by subject.
// Texts are Gujarati in both languages.
export default function PrasangPage() {
  const { t, num } = useLang();
  const [list, setList] = useState(null);
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('all');

  useEffect(() => {
    let cancelled = false;
    fetch('/data/prasang.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !cancelled && setList(d?.prasangs || []))
      .catch(() => !cancelled && setList([]));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!list) return <div className="center-msg">{t('loading')}</div>;

  const bySubject = new Map();
  for (const p of list) {
    if (!bySubject.has(p.subject)) bySubject.set(p.subject, []);
    bySubject.get(p.subject).push(p);
  }
  const subjects = [...bySubject.keys()].sort((a, b) => a.localeCompare(b, 'gu'));
  const terms = searchTerms(query);
  const groups = subjects
    .filter((s) => subject === 'all' || s === subject)
    .map((s) => ({ s, items: bySubject.get(s).filter((p) => matchesAll(norm(`${s} ${p.text}`), terms)) }))
    .filter((g) => g.items.length);

  return (
    <div className="pv">
      <PrasangTabs active="subject" />
      <h1>{t('prasangTitle')}</h1>
      {!list.length ? (
        <p className="pv-meta">{t('prasangNone')}</p>
      ) : (
        <>
          <input className="search pv-search" type="search" placeholder={t('prasangSearch')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="chips" role="tablist" aria-label={t('prasangSubject')}>
            <button className={subject === 'all' ? 'chip on' : 'chip'} onClick={() => setSubject('all')}>{t('all')}</button>
            {subjects.map((s) => (
              <button key={s} className={subject === s ? 'chip on' : 'chip'} onClick={() => setSubject(s)}>
                {s}
                <span className="chip-count">{num(bySubject.get(s).length)}</span>
              </button>
            ))}
          </div>
          {!groups.length && <p className="pv-meta">{t('pravachanNoResults')}</p>}
          {groups.map((g) => (
            <section key={g.s} className="pv-subject">
              <h2>{g.s}</h2>
              {g.items.map((p) => (
                <article key={p.id} className="pv-prasang">
                  <PickBox pick={{ key: `own-${p.id}`, source: `${t('prasangTitle')}: ${g.s}`, title: `${g.s} — ${p.text.slice(0, 40)}…`, text: p.text }} />
                  <Highlightable id={`own-${p.id}`} title={g.s}>
                    {p.text.split(/\n\s*\n/).map((x, i) => (
                      <p key={i} className="prasang-para"><Highlight text={x} terms={terms} /></p>
                    ))}
                  </Highlightable>
                </article>
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
