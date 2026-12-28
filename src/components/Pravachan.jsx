import { Fragment, useEffect, useMemo, useState } from 'react';
import { norm, Highlight, snippet, searchTerms } from '../textSearch.jsx';
import { useLang } from '../i18n.js';
import PickBox from './PickBox.jsx';
import { Highlightable } from './Highlights.jsx';
import AdminTabs from './AdminTabs.jsx';
import { isAdminUnlocked, isPravachanUnlocked } from '../storage.js';
import { CODE_HASH, Gate } from './Admin.jsx';

// Pravachan library (#/pravachan, #/pravachan/<id>, #/pravachan/<id>/<itemKey>):
// reachable only through the admin page, behind the same access code and after
// its locked tab there has been tapped 5 times (PravachanTab.jsx).
// Content is static in public/data/pravachan.json: pravachans[] with a subject and
// sections[] of items ({ type: 'p' | 'quote' | 'prasang' | 'img', title?, text, src? }; img text = caption).
// Paragraphs inside an item are split by \n.

const paragraphs = (text) => text.split('\n');

// Sub-tabs: long and short library pravachans, and the ones made in the builder (custom).
// A library entry may set length: 'short' | 'long'; otherwise up to 15 minutes counts as short.
const GROUPS = ['long', 'short', 'custom'];
const GU_DIGITS = '૦૧૨૩૪૫૬૭૮૯';
function minutes(duration) {
  const m = String(duration || '').replace(/[૦-૯]/g, (d) => GU_DIGITS.indexOf(d)).match(/\d+/);
  return m ? Number(m[0]) : null;
}
const groupOf = (p) => p.group || p.length || (minutes(p.duration) !== null && minutes(p.duration) <= 15 ? 'short' : 'long');
const GROUP_KEY = 'vachanamrut-quiz:pravachan-group';

// Every item, flattened with its place in the pravachan, for search and jumping
function flatten(pravachans) {
  const out = [];
  for (const p of pravachans)
    p.sections.forEach((s, si) =>
      s.items.forEach((it, ii) =>
        out.push({ p, section: s, item: it, key: `${si}-${ii}`, hay: norm(`${it.title || ''} ${it.text} ${s.heading}`) })
      )
    );
  return out;
}

export default function Pravachan({ id, itemKey }) {
  const { t, num } = useLang();
  const [unlocked, setUnlocked] = useState(() => isAdminUnlocked(CODE_HASH));
  const [lib, setLib] = useState(null);
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('all');
  const [prasangOnly, setPrasangOnly] = useState(false);
  const [group, setGroupState] = useState(() => {
    try {
      const g = sessionStorage.getItem(GROUP_KEY);
      return GROUPS.includes(g) ? g : 'long';
    } catch {
      return 'long';
    }
  });
  const setGroup = (g) => {
    setGroupState(g);
    setSubject('all');
    try {
      sessionStorage.setItem(GROUP_KEY, g);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (!unlocked) return;
    // The hand-added library plus the pravachans published from the builder
    const get = (name) =>
      fetch(`/data/${name}.json`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { pravachans: [] }))
        .catch(() => ({ pravachans: [] }));
    Promise.all([get('pravachan'), get('pravachan-made')]).then(([a, b]) =>
      setLib({
        pravachans: [
          ...(a.pravachans || []),
          ...(b.pravachans || []).map((p) => ({ ...p, group: 'custom' })),
        ],
      })
    );
  }, [unlocked]);

  const all = useMemo(() => (lib ? flatten(lib.pravachans) : []), [lib]);

  // A direct link before the tab is switched on goes back to the admin page
  const tabLocked = unlocked && !isPravachanUnlocked();
  useEffect(() => {
    if (tabLocked) window.location.replace('#/enabledisablequizes');
  }, [tabLocked]);

  // Jump to (and flash) the item opened from a search result
  useEffect(() => {
    if (!lib || !id || !itemKey) return;
    const el = document.getElementById(`pv-${itemKey}`);
    if (el) {
      el.scrollIntoView({ block: 'start' });
      el.classList.add('flash');
      const tm = setTimeout(() => el.classList.remove('flash'), 1600);
      return () => clearTimeout(tm);
    }
  }, [lib, id, itemKey]);

  if (!unlocked) return <Gate title={t('pravachanTitle')} onUnlock={() => setUnlocked(true)} />;
  if (tabLocked) return null;
  if (!lib) return <div className="center-msg">{t('loading')}</div>;

  const pravachans = lib.pravachans;
  const current = id && pravachans.find((p) => p.id === id);

  if (current) {
    return (
      <article className="pv">
        <a className="pv-back" href="#/pravachan">← {t('pravachanBack')}</a>
        <p className="pv-kicker">{current.subject}</p>
        <h1>{current.title}</h1>
        {current.subtitle && <p className="pv-subtitle">{current.subtitle}</p>}
        <p className="pv-meta">
          {[current.kind, current.date, current.duration && `${t('pravachanTime')} ${current.duration}`].filter(Boolean).join(' · ')}
        </p>
        <Highlightable id={`pv-${current.id}`} title={current.title}>
        {current.sections.map((s, si) => (
          <section key={si} className="pv-section">
            {s.heading && <h2>{s.heading}</h2>}
            {s.items.map((it, ii) => {
              const key = `${si}-${ii}`;
              if (it.type === 'prasang')
                return (
                  <div key={key} id={`pv-${key}`} className="pv-prasang">
                    <h3>{it.title}</h3>
                    <PickBox pick={{ key: `pv-${current.id}-${key}`, source: `${t('pickFromPravachan')}: ${current.title}${current.subtitle ? ` (${current.subtitle})` : ''}`, title: it.title || current.title, text: it.text }} />
                    {paragraphs(it.text).map((x, i) => <p key={i}>{x}</p>)}
                  </div>
                );
              if (it.type === 'img')
                return (
                  <figure key={key} id={`pv-${key}`} className="pv-img">
                    <img src={it.src} alt={it.text} loading="lazy" />
                    {it.text && <figcaption>{it.text}</figcaption>}
                  </figure>
                );
              if (it.type === 'quote')
                return (
                  <blockquote key={key} id={`pv-${key}`} className="pv-quote">
                    <PickBox pick={{ key: `pv-${current.id}-${key}`, source: `${t('pickFromPravachan')}: ${current.title}`, title: s.heading || current.title, text: it.text }} />
                    {paragraphs(it.text).map((x, i) => <p key={i}>{x}</p>)}
                  </blockquote>
                );
              // Longer paragraphs often hold a prasang too, so they can be picked as well
              return (
                <Fragment key={key}>
                  {it.text.length > 200 && (
                    <PickBox pick={{ key: `pv-${current.id}-${key}`, source: `${t('pickFromPravachan')}: ${current.title}`, title: s.heading || current.title, text: it.text }} />
                  )}
                  <p id={`pv-${key}`} className="pv-p">{it.text}</p>
                </Fragment>
              );
            })}
          </section>
        ))}
        </Highlightable>
        {current.source && <p className="pv-source">{t('praptiSource')} {current.source}</p>}
      </article>
    );
  }

  const inGroup = pravachans.filter((p) => groupOf(p) === group);
  const subjects = [...new Set(inGroup.map((p) => p.subject))];
  const terms = norm(query).split(/\s+/).filter(Boolean);
  const inSubject = (p) => groupOf(p) === group && (subject === 'all' || p.subject === subject);
  const results = terms.length
    ? all.filter(
        (r) =>
          inSubject(r.p) &&
          (!prasangOnly || r.item.type === 'prasang') &&
          terms.every((x) => r.hay.includes(x) || norm(`${r.p.title} ${r.p.subject}`).includes(x))
      )
    : [];
  const prasangList = !terms.length && prasangOnly ? all.filter((r) => inSubject(r.p) && r.item.type === 'prasang') : [];
  const prasangCount = (p) => p.sections.reduce((a, s) => a + s.items.filter((i) => i.type === 'prasang').length, 0);

  const ResultRow = ({ r }) => (
    <a className="pv-result" href={`#/pravachan/${r.p.id}/${r.key}`}>
      <small>{[r.p.subject, r.p.title, r.section.heading].filter(Boolean).join(' › ')}</small>
      {r.item.title && <strong><Highlight text={r.item.title} terms={terms} /></strong>}
      <span><Highlight text={snippet(r.item.text, terms)} terms={terms} /></span>
    </a>
  );

  return (
    <div className="pv">
      <AdminTabs active="pravachan" />
      <h1>{t('pravachanTitle')}</h1>
      <nav className="chips prapti-tabs prapti-subtabs pv-groups" role="tablist">
        {GROUPS.map((g) => (
          <button key={g} role="tab" aria-selected={group === g} className={group === g ? 'chip on' : 'chip'} onClick={() => setGroup(g)}>
            {t(`pravachanGroup_${g}`)} ({num(pravachans.filter((p) => groupOf(p) === g).length)})
          </button>
        ))}
      </nav>
      <input
        className="search pv-search"
        type="search"
        placeholder={t('pravachanSearch')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="chips" role="tablist" aria-label={t('pickSubject')}>
        <button className={subject === 'all' ? 'chip on' : 'chip'} onClick={() => setSubject('all')}>{t('all')}</button>
        {subjects.map((s) => (
          <button key={s} className={subject === s ? 'chip on' : 'chip'} onClick={() => setSubject(s)}>{s}</button>
        ))}
        <button className={prasangOnly ? 'chip on' : 'chip'} onClick={() => setPrasangOnly((v) => !v)}>
          {t('pravachanPrasangOnly')}
        </button>
      </div>

      {terms.length ? (
        <section className="pv-results">
          <p className="pv-meta">{results.length ? t('pravachanResults', { n: num(results.length) }) : t('pravachanNoResults')}</p>
          {results.map((r) => <ResultRow key={`${r.p.id}-${r.key}`} r={r} />)}
        </section>
      ) : prasangOnly ? (
        <section className="pv-results">
          <p className="pv-meta">{t('pravachanPrasangs', { n: num(prasangList.length) })}</p>
          {prasangList.map((r) => <ResultRow key={`${r.p.id}-${r.key}`} r={r} />)}
        </section>
      ) : (
        // One grid for all cards, so they sit side by side as the screen allows
        <div className="grid pv-grid">
          {subjects
            .filter((s) => subject === 'all' || s === subject)
            .flatMap((s) => inGroup.filter((p) => p.subject === s))
            .map((p) => (
              <a key={p.id} className="card" href={`#/pravachan/${p.id}`}>
                <div className="card-top"><span className="card-sec">{p.kind}</span></div>
                <h3>{p.title}</h3>
                {p.subject !== p.title && <p className="card-meta">{p.subject}</p>}
                {p.subtitle && <p className="card-meta">{p.subtitle}</p>}
                <p className="card-range">{t('pravachanPrasangs', { n: num(prasangCount(p)) })}{p.date ? ` · ${p.date}` : ''}</p>
                <span className="card-cta">{t('pravachanRead')}</span>
              </a>
            ))}
          {!inGroup.length && <p className="pv-meta">{t('pravachanGroupEmpty')}</p>}
        </div>
      )}
    </div>
  );
}
